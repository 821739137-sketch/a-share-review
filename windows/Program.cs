using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace ReviewDesk;

internal static class Program
{
    internal const string AppName = "🔥A股复盘";
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        try
        {
            var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "复盘台社区版");
            using var files = new ReviewFiles(folder);
            using var window = new ReviewWindow(files, folder);
            Application.Run(window);
        }
        catch (Exception ex)
        {
            MessageBox.Show(ex.Message, AppName + "无法打开", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}

internal sealed class ReviewFiles : IDisposable
{
    private static readonly HashSet<string> Keys =
    [
        "review-desk-v1", "review-desk-market-sort", "review-desk-broker-client",
        "review-desk-broker-sync", "review-desk-broker-modern-trades"
    ];

    private readonly string recordsPath;
    private readonly string attachments;
    private readonly FileStream instanceLock;
    internal Dictionary<string, string> Records { get; private set; } = [];

    internal ReviewFiles(string folder)
    {
        Directory.CreateDirectory(folder);
        try
        {
            instanceLock = File.Open(Path.Combine(folder, ".lock"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
        }
        catch (IOException ex)
        {
            throw new InvalidOperationException("无法取得记录文件的访问权限。请检查🔥A股复盘是否已经打开。", ex);
        }

        recordsPath = Path.Combine(folder, "记录.json");
        attachments = Path.Combine(folder, "附件");
        try
        {
            Directory.CreateDirectory(attachments);
            if (!File.Exists(recordsPath)) return;
            Records = JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(recordsPath))
                ?? throw new JsonException();
            if (Records.TryGetValue("review-desk-v1", out var data))
            {
                using var document = JsonDocument.Parse(data);
                if (document.RootElement.ValueKind != JsonValueKind.Object) throw new JsonException();
            }
        }
        catch (Exception ex)
        {
            instanceLock.Dispose();
            throw new InvalidOperationException("无法读取本机复盘记录，原文件已保留。", ex);
        }
    }

    internal void Store(string key, string value)
    {
        if (!Keys.Contains(key)) throw new InvalidOperationException("无法处理这项请求。");
        var next = new Dictionary<string, string>(Records) { [key] = value };
        Write(recordsPath, JsonSerializer.Serialize(next));
        Records = next;
    }

    internal string? Attachment(string operation, string key, string? value)
    {
        if (!Regex.IsMatch(key, @"^(image:|quotes:bars:)[a-zA-Z0-9:|.\-]{1,100}$"))
            throw new InvalidOperationException("附件名称无效。");
        var path = Path.Combine(attachments, Convert.ToBase64String(Encoding.UTF8.GetBytes(key)).Replace('/', '_') + ".json");
        switch (operation)
        {
            case "get": return File.Exists(path) ? File.ReadAllText(path) : null;
            case "put" when value is not null: Write(path, value); return null;
            case "delete": File.Delete(path); return null;
            default: throw new InvalidOperationException("无法处理这项请求。");
        }
    }

    internal static void Write(string path, string text)
    {
        var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            File.WriteAllText(temp, text);
            if (File.Exists(path)) File.Replace(temp, path, null);
            else File.Move(temp, path);
        }
        finally
        {
            if (File.Exists(temp)) File.Delete(temp);
        }
    }

    public void Dispose() => instanceLock.Dispose();
}

internal sealed class ReviewWindow : Form
{
    private const string Home = "https://reviewdesk.local/index.html";
    private static readonly HttpClient DataClient = new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
    {
        Timeout = TimeSpan.FromSeconds(12)
    };
    private static readonly Dictionary<string, string[]> PublicPaths = new()
    {
        ["push2.eastmoney.com"] = ["/api/qt/ulist.np/get", "/api/qt/clist/get"],
        ["79.push2.eastmoney.com"] = ["/api/qt/clist/get"],
        ["emweb.securities.eastmoney.com"] = ["/PC_HSF10/CoreConception/PageAjax"],
        ["push2delay.eastmoney.com"] = ["/api/qt/ulist.np/get", "/api/qt/clist/get", "/api/qt/stock/get"],
        ["searchapi.eastmoney.com"] = ["/api/suggest/get"],
        ["push2his.eastmoney.com"] = ["/api/qt/stock/kline/get", "/api/qt/stock/trends2/get", "/api/qt/stock/fflow/daykline/get"],
        ["push2ex.eastmoney.com"] = ["/getTopicZTPool", "/getTopicDTPool", "/getTopicZBPool", "/getAllStockChanges"],
        ["ifzq.gtimg.cn"] = ["/appstock/app/fqkline/get", "/appstock/app/day/query"],
        ["api-one-wscn.awtmt.com"] = ["/apiv1/content/lives"],
        ["np-anotice-stock.eastmoney.com"] = ["/api/security/ann"],
        ["datacenter-web.eastmoney.com"] = ["/api/data/v1/get"]
    };

    private readonly ReviewFiles files;
    private readonly BrokerReader broker;
    private readonly WebView2 web = new() { Dock = DockStyle.Fill };

    internal ReviewWindow(ReviewFiles files, string folder)
    {
        this.files = files;
        var schema = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "BrokerColumns.json"));
        broker = new BrokerReader(schema);
        Text = Program.AppName;
        ClientSize = new Size(1260, 850);
        MinimumSize = new Size(640, 460);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(web);
        Shown += async (_, _) =>
        {
            try
            {
                var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: Path.Combine(folder, "WebView2"));
                await web.EnsureCoreWebView2Async(environment);
                var core = web.CoreWebView2;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.AreHostObjectsAllowed = false;
                core.Settings.IsStatusBarEnabled = false;
                core.SetVirtualHostNameToFolderMapping("reviewdesk.local", Path.Combine(AppContext.BaseDirectory, "web"),
                    CoreWebView2HostResourceAccessKind.Deny);
                core.NavigationStarting += (_, args) =>
                {
                    if (IsHome(args.Uri)) return;
                    args.Cancel = true;
                    if (args.IsUserInitiated && !args.IsRedirected) OpenLink(args.Uri);
                };
                core.FrameNavigationStarting += (_, args) => args.Cancel = true;
                core.NewWindowRequested += (_, args) =>
                {
                    args.Handled = true;
                    if (args.IsUserInitiated) OpenLink(args.Uri);
                };
                core.WebMessageReceived += Receive;
                var bridge = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "DesktopBridge.js"));
                using var parsed = JsonDocument.Parse(schema);
                var initial = JsonSerializer.Serialize(new { records = files.Records, brokerColumns = parsed.RootElement });
                await core.AddScriptToExecuteOnDocumentCreatedAsync(
                    "if (window === top && location.origin === 'https://reviewdesk.local') {\n" +
                    "window.reviewDeskInitial = " + initial + ";\n" + bridge + "\n}");
                core.Navigate(Home);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show(this, "请先安装 Microsoft Edge WebView2 Runtime，再打开🔥A股复盘。", Text);
                Close();
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, ex.Message, Text);
                Close();
            }
        };
    }

    private static bool IsHome(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var address) && address.GetLeftPart(UriPartial.Path) == Home;

    private static void OpenLink(string url)
    {
        if (Uri.TryCreate(url, UriKind.Absolute, out var address) &&
            address.Scheme is "https" or "http" && address.Host != "reviewdesk.local")
        {
            try { Process.Start(new ProcessStartInfo(address.AbsoluteUri) { UseShellExecute = true }); }
            catch (System.ComponentModel.Win32Exception) { }
        }
    }

    private async void Receive(object? sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        if (!IsHome(args.Source)) return;
        using var request = JsonDocument.Parse(args.WebMessageAsJson);
        var message = request.RootElement;
        if (message.ValueKind != JsonValueKind.Object || !message.TryGetProperty("id", out var requestId) ||
            !requestId.TryGetInt32(out var id)) return;
        string? Field(string key) => message.TryGetProperty(key, out var field) && field.ValueKind == JsonValueKind.String ? field.GetString() : null;
        string Need(string key) => Field(key) ?? throw new InvalidOperationException("无法处理这项请求。");
        object? value = null;
        string? error = null;
        try
        {
            switch (Need("action"))
            {
                case "store": files.Store(Need("key"), Need("value")); break;
                case "attachment": value = files.Attachment(Need("operation"), Need("key"), Field("value")); break;
                case "saveFile": value = SaveFile(Need("name"), Need("text")); break;
                case "quote": value = await Quote(Need("url")); break;
                case "listBrokerTargets": value = broker.ListTargets(); break;
                case "readGenericBroker": value = await broker.Read(Need("target"), Need("kind")); break;
                default: throw new InvalidOperationException("无法处理这项请求。");
            }
        }
        catch (Exception ex) { error = ex.Message; }
        if (!IsDisposed && IsHome(web.CoreWebView2.Source))
            web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, value, error }));
    }

    private bool SaveFile(string name, string text)
    {
        using var picker = new SaveFileDialog
        {
            FileName = Path.GetFileName(name),
            Filter = name.EndsWith(".csv", StringComparison.OrdinalIgnoreCase) ? "CSV|*.csv" : "JSON|*.json"
        };
        if (picker.ShowDialog(this) != DialogResult.OK) return false;
        ReviewFiles.Write(picker.FileName, text);
        return true;
    }

    private static async Task<string> Quote(string address)
    {
        if (!Uri.TryCreate(address, UriKind.Absolute, out var url) || url.Scheme != "https" ||
            !url.IsDefaultPort || url.UserInfo.Length != 0 || !PublicPaths.TryGetValue(url.Host, out var paths) ||
            !paths.Contains(url.AbsolutePath))
            throw new InvalidOperationException("无法处理这项请求。");
        using var response = await DataClient.GetAsync(url);
        if (!response.IsSuccessStatusCode) throw new InvalidOperationException("公开数据源暂不可用。");
        return await response.Content.ReadAsStringAsync();
    }
}
