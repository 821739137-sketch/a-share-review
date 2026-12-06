(() => {
  const send = (action, fields) => window.webkit.messageHandlers.reviewDesk.postMessage({action, ...fields});
  const records = window.reviewDeskInitialRecords;
  delete window.reviewDeskInitialRecords;
  const desktop = {
    platform: "macOS",
    brokerColumns: window.reviewDeskBrokerColumns,
    listBrokerTargets: () => send("listBrokerTargets"),
    readGenericBroker: (target, kind) => send("readGenericBroker", {target, kind}),
    records: {
      getItem: (key) => records[key] ?? null,
      async setItem(key, value) {
        await send("store", {key, value});
        records[key] = value;
      }
    },
    async json(url) {
      return JSON.parse(await send("quote", {url: String(url)}));
    },
    async attachments(operation, key, value) {
      if (key === "workbook") return null;
      const result = await send("attachment", {operation, key, value: value === undefined ? null : JSON.stringify(value)});
      return typeof result === "string" ? JSON.parse(result) : null;
    },
    saveFile: (name, text) => send("saveFile", {name, text}),
    readBroker: (source, kind, prompt) => send("readBroker", {source, kind, prompt}),
    openModernBroker: () => send("openModernBroker"),
    speechStart: (id) => send("speechStart", {id}),
    speechStatus: (id) => send("speechStatus", {id}),
    speechStop: (id) => send("speechStop", {id}),
    speechCancel: (id) => send("speechCancel", {id})
  };
  delete window.reviewDeskBrokerColumns;
  Object.defineProperty(window, "reviewDeskDesktop", {value: desktop});
})();
