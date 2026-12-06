(() => {
  const {records, brokerColumns} = window.reviewDeskInitial;
  delete window.reviewDeskInitial;
  const pending = new Map();
  let sequence = 0;
  const bridge = window.chrome.webview;
  bridge.addEventListener("message", ({data}) => {
    const transaction = pending.get(data.id);
    if (!transaction) return;
    pending.delete(data.id);
    if (data.error) transaction.reject(new Error(data.error));
    else transaction.resolve(data.value);
  });
  const send = (action, fields) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, {resolve, reject});
    bridge.postMessage({id, action, ...fields});
  });
  Object.defineProperty(window, "reviewDeskDesktop", {
    value: {
      platform: "windows",
      brokerColumns,
      records: {
        getItem: key => records[key] ?? null,
        async setItem(key, value) {
          await send("store", {key, value});
          records[key] = value;
        }
      },
      json: async url => JSON.parse(await send("quote", {url: String(url)})),
      async attachments(operation, key, value) {
        if (key === "workbook") return null;
        const result = await send("attachment", {operation, key, value: value === undefined ? null : JSON.stringify(value)});
        return typeof result === "string" ? JSON.parse(result) : null;
      },
      saveFile: (name, text) => send("saveFile", {name, text}),
      listBrokerTargets: () => send("listBrokerTargets"),
      readGenericBroker: (target, kind) => send("readGenericBroker", {target, kind})
    }
  });
})();
