using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows.Automation;

namespace ReviewDesk;

internal sealed class BrokerReader(string schema)
{
    private sealed record Target(IntPtr Handle, uint ProcessId, string Name, string Source);
    private sealed record Column(int Index, string Name);
    private sealed record Columns(
        Dictionary<string, string[]> Common, Dictionary<string, string[]> Position, Dictionary<string, string[]> Trade,
        string[] RequiredPosition, string[] RequiredTrade, string[] OrderOnly);

    private readonly Columns columns = JsonSerializer.Deserialize<Columns>(schema,
        new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? throw new JsonException();
    private Dictionary<string, Target> targets = [];
    private Task<object>? pending;

    internal object ListTargets()
    {
        var candidates = new Dictionary<string, Target>();
        EnumWindows((handle, parameter) =>
        {
            if (!IsWindowVisible(handle)) return true;
            _ = GetWindowThreadProcessId(handle, out var pid);
            if (pid == 0 || pid == Environment.ProcessId) return true;
            var title = new StringBuilder(256);
            if (GetWindowText(handle, title, title.Capacity) == 0) return true;
            try
            {
                using var process = Process.GetProcessById((int)pid);
                var source = process.ProcessName;
                var name = title.ToString().Trim() + " · " + source;
                var id = FormattableString.Invariant($"{pid}:{handle.ToInt64()}");
                candidates[id] = new(handle, pid, name, source);
            }
            catch (ArgumentException) { }
            catch (InvalidOperationException) { }
            return true;
        }, IntPtr.Zero);
        targets = candidates;
        return candidates.OrderBy(entry => entry.Value.Name, StringComparer.CurrentCulture)
            .Select(entry => new { id = entry.Key, name = entry.Value.Name }).ToArray();
    }

    internal async Task<object> Read(string id, string kind)
    {
        if (kind is not ("trade" or "position") || !targets.TryGetValue(id, out var target))
            throw new InvalidOperationException("请重新选择已打开的交易窗口。");
        if (pending is { IsCompleted: false })
            throw new InvalidOperationException("上一次窗口读取尚未完成，可改用粘贴交易表格。");
        pending = Task.Run(() => ReadTable(target, kind));
        try { return await pending.WaitAsync(TimeSpan.FromSeconds(10)); }
        catch (TimeoutException) { throw new InvalidOperationException("交易窗口响应超时。请缩小查询范围，或复制表格导入。"); }
        catch (ElementNotAvailableException) { throw new InvalidOperationException("交易窗口已关闭或切换。请刷新列表再试。"); }
        catch (COMException) { throw new InvalidOperationException("交易窗口未向 Windows 提供可读表格。请复制表格导入。"); }
        catch (UnauthorizedAccessException) { throw new InvalidOperationException("Windows 无法读取所选窗口。请在交易软件里复制表格或导出文件。"); }
    }

    private object ReadTable(Target target, string kind)
    {
        _ = GetWindowThreadProcessId(target.Handle, out var pid);
        if (pid != target.ProcessId || !IsWindowVisible(target.Handle))
            throw new InvalidOperationException("窗口已关闭。请刷新列表。");
        var root = AutomationElement.FromHandle(target.Handle);
        var watch = Stopwatch.StartNew();
        var candidates = new Queue<(AutomationElement Element, int Depth)>();
        candidates.Enqueue((root, 0));
        List<string[]>? result = null;
        for (var inspected = 0; candidates.Count > 0 && inspected < 1200; inspected++)
        {
            CheckTime(watch);
            var (element, depth) = candidates.Dequeue();
            if (element.Current.ProcessId != pid || element.Current.IsOffscreen) continue;
            var type = element.Current.ControlType;
            if (type == ControlType.Table || type == ControlType.DataGrid || type == ControlType.List)
            {
                var rows = ReadGrid(element, kind, watch);
                if (rows is not null)
                {
                    if (result is not null) throw new InvalidOperationException("窗口内有多个符合条件的表格。请复制要导入的那一张表。");
                    result = rows;
                    continue;
                }
            }
            if (depth < 13)
                foreach (var child in Children(element).Take(120)) candidates.Enqueue((child, depth + 1));
        }
        if (result is null) throw new InvalidOperationException("没有读到可识别的持仓或成交表。请确认打开了查询页，也可复制带表头的表格。");
        return new { kind, rows = result, source = target.Source, generic = true, partial = true };
    }

    private List<string[]>? ReadGrid(AutomationElement element, string kind, Stopwatch watch)
    {
        var children = Children(element).Take(510).ToArray();
        var headers = element.TryGetCurrentPattern(TablePattern.Pattern, out var table)
            ? ((TablePattern)table).Current.GetColumnHeaders()
            : children.Where(child => child.Current.ControlType == ControlType.Header).SelectMany(Children).Take(100).ToArray();
        if (headers.Length == 0 || headers.Length > 100) return null;
        var matched = Match(headers.Select(Value), kind);
        if (matched is null) return null;

        var rows = new List<string[]> { matched.Select(field => field.Name).ToArray() };
        if (element.TryGetCurrentPattern(GridPattern.Pattern, out var pattern))
        {
            var grid = (GridPattern)pattern;
            var rowCount = grid.Current.RowCount;
            var columnCount = grid.Current.ColumnCount;
            if (columnCount != headers.Length) return null;
            if (rowCount > 500) throw new InvalidOperationException("单次最多读取 500 行。请缩小查询范围。");
            for (var row = 0; row < rowCount; row++)
            {
                CheckTime(watch);
                var index = row;
                rows.Add(matched.Select(field => ReadGridItem(grid, index, field.Index)).ToArray());
            }
        }
        else
        {
            var items = children.Where(child => child.Current.ControlType == ControlType.DataItem ||
                child.Current.ControlType == ControlType.ListItem).ToArray();
            if (children.Length == 510 || items.Length > 500)
                throw new InvalidOperationException("单次最多读取 500 行。请缩小查询范围。");
            foreach (var row in items)
            {
                CheckTime(watch);
                var cells = Children(row).Take(headers.Length + 1).ToArray();
                if (cells.Length != headers.Length) continue;
                rows.Add(matched.Select(field => Value(cells[field.Index])).ToArray());
            }
        }
        return rows.Count > 1 ? rows : null;
    }

    private Column[]? Match(IEnumerable<string> headers, string kind)
    {
        var labels = headers.Select(Normalize).ToArray();
        if (columns.OrderOnly.Select(Normalize).Any(labels.Contains)) return null;
        var aliases = new Dictionary<string, string>();
        foreach (var (name, synonyms) in columns.Common.Concat(kind == "trade" ? columns.Trade : columns.Position))
        {
            aliases[Normalize(name)] = name;
            foreach (var synonym in synonyms) aliases[Normalize(synonym)] = name;
        }
        var seen = new HashSet<string>();
        var fields = new List<Column>();
        for (var i = 0; i < labels.Length; i++)
            if (aliases.TryGetValue(labels[i], out var name) && seen.Add(name)) fields.Add(new(i, name));
        var required = kind == "trade" ? columns.RequiredTrade : columns.RequiredPosition;
        return required.All(seen.Contains) ? fields.ToArray() : null;
    }

    private static string ReadGridItem(GridPattern grid, int row, int column)
    {
        try { return Value(grid.GetItem(row, column)); }
        catch (ElementNotAvailableException) { return ""; }
        catch (InvalidOperationException) { return ""; }
        catch (ArgumentOutOfRangeException) { return ""; }
    }

    private static string Normalize(string text)
    {
        var compact = Regex.Replace(text.Normalize(NormalizationForm.FormKC).ToLowerInvariant(), @"\s+", "");
        return Regex.Replace(compact, @"\((股|份|元|%)\)$|%$", "");
    }

    private static IEnumerable<AutomationElement> Children(AutomationElement root)
    {
        var walker = TreeWalker.ControlViewWalker;
        for (var child = walker.GetFirstChild(root); child is not null; child = walker.GetNextSibling(child))
            yield return child;
    }

    private static string Value(AutomationElement element)
    {
        if (element.Current.IsPassword) return "";
        if (element.TryGetCurrentPattern(ValuePattern.Pattern, out var pattern) &&
            ((ValuePattern)pattern).Current.Value is { Length: > 0 } value) return value.Trim();
        return element.Current.Name?.Trim() ?? "";
    }

    private static void CheckTime(Stopwatch watch)
    {
        if (watch.Elapsed > TimeSpan.FromSeconds(8)) throw new TimeoutException();
    }

    private delegate bool EnumCallback(IntPtr handle, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumCallback callback, IntPtr parameter);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr handle);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr handle, StringBuilder text, int capacity);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr handle, out uint processId);
}
