codexPlus.extension((ctx) => {
  const ID = "opencode-go-quota";
  const STYLE_ID = "codex-plus-ext-opencode-go-quota-style";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const WINDOWS = [
    ["rolling", "滚动窗口 (5h)", "5 小时"],
    ["weekly", "周窗口", "本周"],
    ["monthly", "月窗口", "本月"],
  ];

  let state = null;
  let lastSync = 0;
  let host = null;
  let chip = null;
  let collapsed = false;
  let detailsView = false;
  try { collapsed = Boolean(ctx.storage.get("collapsed", false)); } catch {}

  const remaining = (meter) =>
    meter && Number.isFinite(meter.percent)
      ? Math.max(0, Math.min(100, Math.round((100 - meter.percent) * 10) / 10))
      : null;

  const colorFor = (left) => {
    if (left <= 20) return "var(--color-text-execution-output-error, light-dark(#dc2626, #ef4444))";
    if (left <= 50) return "light-dark(#d97706, #f59e0b)";
    return "light-dark(#16a34a, #22c55e)";
  };

  const fullDate = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "未知" : d.toLocaleString("zh-CN", { hour12: false });
  };

  const shortReset = (iso) => {
    const ms = Date.parse(iso) - Date.now();
    if (!Number.isFinite(ms)) return "—";
    if (ms <= 0) return "已重置";
    const mins = Math.floor(ms / 60000);
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);
    if (days > 0) return `${days}d${hours % 24}h`;
    const remMins = mins % 60;
    return remMins ? `${hours}h${remMins}m` : `${hours}h`;
  };

  const sinceSync = () => {
    if (!lastSync) return "—";
    const sec = Math.max(0, Math.floor((Date.now() - lastSync) / 1000));
    if (sec < 60) return "刚刚";
    if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`;
    return `${Math.floor(sec / 3600)} 小时前`;
  };

  const makeIcon = () => {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("width", "13");
    svg.setAttribute("height", "13");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", "M13.2 7.2A5.2 5.2 0 1 0 12.6 11M13.2 3.6v3.6H9.6");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.4");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
    return svg;
  };

  const paint = () => {
    if (!host || !host.isConnected) return;
    const main = host.querySelector("[data-go-quota=main]");
    const detail = host.querySelector("[data-go-quota=detail]");
    if (!main || !detail) return;

    host.hidden = collapsed;
    if (chip) chip.hidden = !collapsed;
    main.hidden = detailsView;
    detail.hidden = !detailsView;

    const status = main.querySelector("[data-go-quota=status]");
    const rows = main.querySelector("[data-go-quota=rows]");
    const sync = main.querySelector("[data-go-quota=sync]");
    const estimate = main.querySelector("[data-go-quota=estimate]");
    const detailBody = detail.querySelector("[data-go-quota=detail-body]");
    if (!status || !rows || !sync || !estimate || !detailBody) return;

    rows.innerHTML = "";
    detailBody.innerHTML = "";
    sync.textContent = `上次同步 ${sinceSync()}`;

    const error = state?.error;
    status.className = `go-quota-status ${error ? "is-error" : state ? "is-ok" : ""}`;
    status.textContent = error ? `连接异常 · ${error}` : state ? "已连接" : "连接中…";

    if (chip) {
      const monthlyLeft = remaining(state?.monthly);
      chip.className = `go-quota-chip ${error ? "is-error" : monthlyLeft !== null && monthlyLeft <= 50 ? "is-warn" : "is-ok"}`;
      const label = chip.querySelector("[data-go-quota=chip-label]");
      const value = chip.querySelector("[data-go-quota=chip-value]");
      if (label) label.textContent = "OpenCode GO";
      if (value) {
        value.textContent = error ? "额度不可用" : monthlyLeft === null ? "剩余 —" : `月剩余 ${Math.round(monthlyLeft)}%`;
        value.style.color = error ? "var(--color-text-execution-output-error, #dc2626)" : colorFor(monthlyLeft ?? 0);
      }
    }

    if (error || !state) {
      const note = document.createElement("div");
      note.className = "go-quota-note";
      note.textContent = error ? `额度不可用 · ${error}` : "额度加载中…";
      rows.append(note);
      detailBody.append(note);
      estimate.textContent = "预计可用至 —";
      return;
    }

    for (const [key, label, fullLabel] of WINDOWS) {
      const meter = state[key];
      const left = remaining(meter);
      const color = colorFor(left ?? 0);

      const row = document.createElement("div");
      row.className = "go-quota-row";
      const top = document.createElement("div");
      top.className = "go-quota-row-top";
      const name = document.createElement("span");
      name.className = "go-quota-name";
      name.textContent = label;
      const right = document.createElement("span");
      right.className = "go-quota-right";
      const pct = document.createElement("span");
      pct.className = "go-quota-pct";
      pct.style.color = color;
      pct.textContent = left === null ? "剩余 —" : `剩余 ${Math.round(left)}%`;
      const time = document.createElement("span");
      time.className = "go-quota-time";
      time.textContent = `⏱ ${shortReset(meter?.resetsAt)}`;
      time.title = meter?.resetsAt ? `${fullLabel}重置：${fullDate(meter.resetsAt)}` : `${fullLabel}重置时间未知`;
      right.append(pct, time);
      top.append(name, right);

      const bar = document.createElement("div");
      bar.className = "go-quota-bar";
      bar.title = left === null
        ? `${fullLabel}：额度暂不可用`
        : `${fullLabel}：剩余 ${left}%，已用 ${Math.round((100 - left) * 10) / 10}%`;
      const fill = document.createElement("div");
      fill.className = "go-quota-fill";
      fill.style.width = left === null ? "0%" : `${left}%`;
      fill.style.backgroundColor = color;
      bar.append(fill);
      row.append(top, bar);
      rows.append(row);

      const item = document.createElement("div");
      item.className = "go-quota-detail-item";
      const head = document.createElement("div");
      head.className = "go-quota-detail-head";
      const title = document.createElement("span");
      title.textContent = fullLabel;
      const value = document.createElement("span");
      value.style.color = color;
      value.textContent = left === null ? "—" : `剩余 ${Math.round(left)}%`;
      head.append(title, value);
      const when = document.createElement("div");
      when.className = "go-quota-detail-when";
      when.textContent = meter?.resetsAt ? `重置时间：${fullDate(meter.resetsAt)}` : "重置时间未知";
      item.append(head, when);
      detailBody.append(item);
    }

    const monthlyReset = state.monthly?.resetsAt;
    const d = monthlyReset ? new Date(monthlyReset) : null;
    estimate.textContent = d && !Number.isNaN(d.getTime())
      ? `预计可用至 ${d.getMonth() + 1}月${d.getDate()}日`
      : "预计可用至 —";
    estimate.title = monthlyReset ? `月度额度重置：${fullDate(monthlyReset)}` : "月度额度重置时间未知";
  };

  const refresh = async (force = false) => {
    try {
      state = await ctx.backend.call("usage", { force });
    } catch {
      state = { error: "后台未响应" };
    }
    lastSync = Date.now();
    paint();
  };

  ctx.effect(() => {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.setAttribute("data-codex-plus-ext", ID);
    style.textContent = `
      .go-quota-host {
        container-type: inline-size;
        margin: auto 8px 4px;
        padding: 9px 10px 7px;
        border: 1px solid var(--codex-plus-border-subtle, var(--codex-plus-border, transparent));
        border-radius: 10px;
        color: var(--codex-plus-text, inherit);
        font-family: inherit;
        font-size: 12px;
        line-height: 16px;
      }
      .go-quota-head { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; }
      .go-quota-head-left { display: flex; align-items: baseline; gap: 6px; }
      .go-quota-head-actions { display: flex; align-items: center; gap: 1px; flex: 0 0 auto; }
      .go-quota-title { font-size: 13px; font-weight: 600; color: var(--codex-plus-text, inherit); }
      .go-quota-domain { font-size: 11px; color: var(--codex-plus-text-tertiary, inherit); }
      .go-quota-refresh, .go-quota-collapse {
        display: inline-flex; align-items: center; justify-content: center;
        width: 20px; height: 20px; padding: 0; border: 0; border-radius: 6px;
        background: transparent; color: var(--codex-plus-text-tertiary, inherit); cursor: pointer;
      }
      .go-quota-collapse { font-size: 13px; }
      .go-quota-refresh:hover, .go-quota-collapse:hover {
        background: color-mix(in srgb, var(--codex-plus-text) 8%, transparent);
        color: var(--codex-plus-text, inherit);
      }
      .go-quota-status { display: flex; align-items: center; gap: 6px; margin: 7px 0 9px; font-size: 12px; color: var(--codex-plus-text-secondary, inherit); }
      .go-quota-status::before { content: ""; width: 6px; height: 6px; border-radius: 999px; background: var(--codex-plus-text-tertiary, #999); }
      .go-quota-status.is-ok::before { background: light-dark(#16a34a, #22c55e); }
      .go-quota-status.is-error::before { background: var(--color-text-execution-output-error, #dc2626); }
      .go-quota-rows { display: grid; gap: 11px; }
      .go-quota-row { display: grid; gap: 5px; }
      .go-quota-row-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .go-quota-name { font-size: 12px; color: var(--codex-plus-text, inherit); }
      .go-quota-right { display: flex; align-items: center; gap: 8px; white-space: nowrap; }
      .go-quota-pct { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
      .go-quota-time { font-size: 11px; font-variant-numeric: tabular-nums; color: var(--codex-plus-text-tertiary, inherit); }
      .go-quota-bar {
        height: 6px; border-radius: 999px; overflow: hidden;
        background: color-mix(in srgb, var(--codex-plus-text) 10%, transparent);
      }
      .go-quota-fill { height: 100%; border-radius: 999px; transition: width .3s ease, background-color .3s ease; }
      .go-quota-footer { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 11px; }
      .go-quota-sync-btn {
        display: inline-flex; align-items: center; gap: 4px;
        padding: 2px 6px; border: 0; border-radius: 6px;
        background: transparent; color: var(--codex-plus-text-secondary, inherit);
        font-family: inherit; font-size: 11px; cursor: pointer;
      }
      .go-quota-sync-btn:hover { background: color-mix(in srgb, var(--codex-plus-text) 7%, transparent); }
      .go-quota-sync { font-size: 11px; color: var(--codex-plus-text-tertiary, inherit); }
      .go-quota-meta {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        margin-top: 7px; font-size: 11px; color: var(--codex-plus-text-tertiary, inherit);
      }
      .go-quota-details {
        padding: 0; border: 0; background: transparent; font-family: inherit; font-size: 11px;
        color: var(--codex-plus-text-tertiary, inherit); cursor: pointer;
      }
      .go-quota-details:hover { color: var(--codex-plus-text, inherit); text-decoration: underline; }
      .go-quota-detail-view { display: grid; gap: 10px; }
      .go-quota-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .go-quota-back {
        padding: 2px 6px; border: 0; border-radius: 6px; background: transparent;
        color: var(--codex-plus-text-secondary, inherit); font-family: inherit; font-size: 12px; cursor: pointer;
      }
      .go-quota-back:hover { background: color-mix(in srgb, var(--codex-plus-text) 7%, transparent); }
      .go-quota-detail-body { display: grid; gap: 8px; }
      .go-quota-detail-item {
        padding-bottom: 8px;
        border-bottom: 1px solid var(--codex-plus-border-subtle, var(--codex-plus-border, transparent));
      }
      .go-quota-detail-item:last-child { padding-bottom: 0; border-bottom: 0; }
      .go-quota-detail-head-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; }
      .go-quota-detail-when { margin-top: 2px; font-size: 11px; font-variant-numeric: tabular-nums; color: var(--codex-plus-text-tertiary, inherit); }
      .go-quota-note { padding: 8px 0; font-size: 11px; color: var(--codex-plus-text-tertiary, inherit); }
      .go-quota-host[hidden], .go-quota-chip[hidden], [data-go-quota=main][hidden], [data-go-quota=detail][hidden] { display: none; }
      .go-quota-chip {
        display: flex; align-items: center; gap: 7px;
        margin: auto 8px 4px; padding: 4px 8px; border-radius: 8px;
        color: var(--codex-plus-text, inherit); font-family: inherit; font-size: 12px;
        cursor: pointer;
      }
      .go-quota-chip:hover { background: color-mix(in srgb, var(--codex-plus-text) 5%, transparent); }
      .go-quota-chip::before { content: ""; width: 6px; height: 6px; border-radius: 999px; background: light-dark(#16a34a, #22c55e); }
      .go-quota-chip.is-warn::before { background: light-dark(#d97706, #f59e0b); }
      .go-quota-chip.is-error::before { background: var(--color-text-execution-output-error, #dc2626); }
      .go-quota-chip-label { font-weight: 500; }
      .go-quota-chip-value { font-weight: 600; font-variant-numeric: tabular-nums; }
    `;
    document.head.append(style);
    return () => style.remove();
  });

  ctx.effect(() => {
    const mount = () => {
      if ((host && host.isConnected) || (chip && chip.isConnected)) return;
      const anchor = document.querySelector('button[aria-label="打开个人资料菜单"]');
      const navRoot = document.querySelector("#app-shell-sidebar [data-sidebar-navigation-root]");
      if (!anchor || !navRoot) return;

      let footerRow = anchor;
      while (footerRow.parentElement && footerRow.parentElement !== navRoot) footerRow = footerRow.parentElement;
      if (footerRow.parentElement !== navRoot || footerRow.hasAttribute("data-codex-plus-ext")) return;

      const setCollapsed = (next) => {
        collapsed = next;
        if (!next) detailsView = false;
        try { ctx.storage.set("collapsed", next); } catch {}
        paint();
      };

      const makeActions = () => {
        const actions = document.createElement("div");
        actions.className = "go-quota-head-actions";
        const collapse = document.createElement("button");
        collapse.type = "button";
        collapse.className = "go-quota-collapse";
        collapse.title = "收起";
        collapse.textContent = "⌄";
        collapse.addEventListener("click", (event) => {
          event.stopPropagation();
          setCollapsed(true);
        });
        const button = document.createElement("button");
        button.type = "button";
        button.className = "go-quota-refresh";
        button.title = "刷新额度";
        button.append(makeIcon());
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          refresh(true);
        });
        actions.append(collapse, button);
        return actions;
      };

      const chipEl = document.createElement("div");
      chipEl.setAttribute("data-codex-plus-ext", ID);
      chipEl.className = "go-quota-chip";
      chipEl.title = "展开 OpenCode Go 用量";
      const chipLabel = document.createElement("span");
      chipLabel.className = "go-quota-chip-label";
      chipLabel.setAttribute("data-go-quota", "chip-label");
      const chipValue = document.createElement("span");
      chipValue.className = "go-quota-chip-value";
      chipValue.setAttribute("data-go-quota", "chip-value");
      chipEl.append(chipLabel, chipValue);
      chipEl.addEventListener("click", () => setCollapsed(false));

      const el = document.createElement("div");
      el.setAttribute("data-codex-plus-ext", ID);
      el.className = "go-quota-host";

      const main = document.createElement("div");
      main.setAttribute("data-go-quota", "main");

      const head = document.createElement("div");
      head.className = "go-quota-head";
      const headLeft = document.createElement("div");
      headLeft.className = "go-quota-head-left";
      const title = document.createElement("span");
      title.className = "go-quota-title";
      title.textContent = "OpenCode Go 用量";
      const domain = document.createElement("span");
      domain.className = "go-quota-domain";
      domain.textContent = "opencode.ai";
      headLeft.append(title, domain);
      head.append(headLeft, makeActions());

      const status = document.createElement("div");
      status.className = "go-quota-status";
      status.setAttribute("data-go-quota", "status");

      const rows = document.createElement("div");
      rows.className = "go-quota-rows";
      rows.setAttribute("data-go-quota", "rows");

      const footer = document.createElement("div");
      footer.className = "go-quota-footer";
      const syncBtn = document.createElement("button");
      syncBtn.type = "button";
      syncBtn.className = "go-quota-sync-btn";
      syncBtn.textContent = "↻ 刷新";
      syncBtn.addEventListener("click", () => refresh(true));
      const sync = document.createElement("span");
      sync.className = "go-quota-sync";
      sync.setAttribute("data-go-quota", "sync");
      footer.append(syncBtn, sync);

      const meta = document.createElement("div");
      meta.className = "go-quota-meta";
      const estimate = document.createElement("span");
      estimate.setAttribute("data-go-quota", "estimate");
      const details = document.createElement("button");
      details.type = "button";
      details.className = "go-quota-details";
      details.textContent = "详情";
      details.addEventListener("click", () => {
        detailsView = true;
        paint();
      });
      meta.append(estimate, details);
      main.append(head, status, rows, footer, meta);

      const detail = document.createElement("div");
      detail.className = "go-quota-detail-view";
      detail.setAttribute("data-go-quota", "detail");
      const detailHead = document.createElement("div");
      detailHead.className = "go-quota-detail-head";
      const back = document.createElement("button");
      back.type = "button";
      back.className = "go-quota-back";
      back.textContent = "← 返回";
      back.addEventListener("click", () => {
        detailsView = false;
        paint();
      });
      detailHead.append(back, makeActions());
      const detailBody = document.createElement("div");
      detailBody.className = "go-quota-detail-body";
      detailBody.setAttribute("data-go-quota", "detail-body");
      detail.append(detailHead, detailBody);

      el.append(main, detail);
      navRoot.insertBefore(chipEl, footerRow);
      navRoot.insertBefore(el, footerRow);
      host = el;
      chip = chipEl;
      paint();
      refresh();
    };

    mount();
    const stop = ctx.onScan(mount, { phase: "deferred" });
    return () => {
      stop();
      host?.remove();
      chip?.remove();
      host = null;
      chip = null;
    };
  });

  ctx.effect(() => ctx.setInterval(() => refresh(), 60_000));
  ctx.effect(() => ctx.setInterval(() => paint(), 30_000));
});
