codexPlus.extension((ctx) => {
  const ID = "opencode-go-quota";
  const STYLE_ID = "codex-plus-ext-opencode-go-quota-style";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const isZh = (() => {
    try { return String(navigator.language || "").toLowerCase().startsWith("zh"); } catch { return false; }
  })();

  const TEXT = {
    zh: {
      windows: [["rolling", "滚动窗口 (5h)", "5 小时"], ["weekly", "周窗口", "本周"], ["monthly", "月窗口", "本月"]],
      title: "OpenCode Go 用量",
      connected: "已连接",
      connecting: "连接中…",
      loading: "额度加载中…",
      error: (e) => `连接异常 · ${e}`,
      stale: "刷新失败 · 显示上次数据",
      staleBadge: "数据可能已过期",
      unavailable: (e) => `额度不可用 · ${e}`,
      left: (n) => `剩余 ${n}%`,
      leftNA: "剩余 —",
      low: "偏低",
      critical: "即将耗尽",
      limited: "已限流",
      resets: (label, d) => `${label}重置：${d}`,
      resetUnknown: (label) => `${label}重置时间未知`,
      resetAt: (d) => `重置时间：${d}`,
      resetAtUnknown: "重置时间未知",
      barTip: (label, left, used) => `${label}：剩余 ${left}%，已用 ${used}%`,
      barTipNA: (label) => `${label}：额度暂不可用`,
      refresh: "↻ 刷新",
      refreshing: "刷新中…",
      lastSync: (rel) => `上次同步 ${rel}`,
      justNow: "刚刚",
      minutesAgo: (n) => `${n} 分钟前`,
      hoursAgo: (n) => `${n} 小时前`,
      details: "详情",
      back: "← 返回",
      collapse: "收起",
      expand: "展开 OpenCode Go 用量",
      refreshQuota: "刷新额度",
      chipLabel: "OpenCode GO",
      chipRemaining: (n) => `月剩余 ${n}%`,
      chipUnavailable: "额度不可用",
      cycleUntil: (m, d) => `本月周期至 ${m}月${d}日`,
      cycleTitle: (d) => `本月额度重置时间：${d}`,
      region: "OpenCode Go 额度",
      unknown: "未知",
      resetDone: "已重置",
      dash: "—",
    },
    en: {
      windows: [["rolling", "Rolling (5h)", "5-hour"], ["weekly", "Weekly", "Weekly"], ["monthly", "Monthly", "Monthly"]],
      title: "OpenCode Go usage",
      connected: "Connected",
      connecting: "Connecting…",
      loading: "Loading quota…",
      error: (e) => `Connection error · ${e}`,
      stale: "Refresh failed · showing last data",
      staleBadge: "May be out of date",
      unavailable: (e) => `Quota unavailable · ${e}`,
      left: (n) => `${n}% left`,
      leftNA: "— left",
      low: "Low",
      critical: "Almost out",
      limited: "Rate limited",
      resets: (label, d) => `${label} resets: ${d}`,
      resetUnknown: (label) => `${label} reset time unknown`,
      resetAt: (d) => `Resets: ${d}`,
      resetAtUnknown: "Reset time unknown",
      barTip: (label, left, used) => `${label}: ${left}% left, ${used}% used`,
      barTipNA: (label) => `${label}: quota unavailable`,
      refresh: "↻ Refresh",
      refreshing: "Refreshing…",
      lastSync: (rel) => `Last synced ${rel}`,
      justNow: "just now",
      minutesAgo: (n) => `${n}m ago`,
      hoursAgo: (n) => `${n}h ago`,
      details: "Details",
      back: "← Back",
      collapse: "Collapse",
      expand: "Expand OpenCode Go usage",
      refreshQuota: "Refresh quota",
      chipLabel: "OpenCode GO",
      chipRemaining: (n) => `Monthly left ${n}%`,
      chipUnavailable: "Unavailable",
      cycleUntil: (m, d) => `Cycle ends ${m}/${d}`,
      cycleTitle: (d) => `Monthly quota resets: ${d}`,
      region: "OpenCode Go quota",
      unknown: "unknown",
      resetDone: "Reset",
      dash: "—",
    },
  };
  const L = isZh ? TEXT.zh : TEXT.en;
  const WINDOWS = L.windows;

  let state = null;      // 上次成功的读数
  let error = null;      // 最近一次刷新失败的原因
  let loading = false;
  let lastSync = 0;
  let host = null;
  let chip = null;
  let collapsed = false;
  let detailsView = false;
  try { collapsed = Boolean(ctx.storage.get("collapsed", false)); } catch {}

  const OK_COLOR = "rgb(65, 118, 230)";
  const colorFor = (left) => {
    if (left <= 20) return "var(--color-text-execution-output-error, light-dark(#dc2626, #ef4444))";
    if (left <= 50) return "light-dark(#d97706, #f59e0b)";
    return OK_COLOR;
  };

  const remaining = (meter) =>
    meter && Number.isFinite(meter.percent)
      ? Math.max(0, Math.min(100, Math.round((100 - meter.percent) * 10) / 10))
      : null;

  const levelFor = (meter, left) => {
    if (meter?.status === "rate-limited") return L.limited;
    if (left === null) return null;
    if (left <= 20) return L.critical;
    if (left <= 50) return L.low;
    return null;
  };

  const fullDate = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? L.unknown : d.toLocaleString(isZh ? "zh-CN" : "en-US", { hour12: false });
  };

  const shortReset = (iso) => {
    const ms = Date.parse(iso) - Date.now();
    if (!Number.isFinite(ms)) return L.dash;
    if (ms <= 0) return L.resetDone;
    const mins = Math.floor(ms / 60000);
    if (mins < 60) return `${mins}m`;
    const hours = Math.floor(mins / 60);
    const days = Math.floor(hours / 24);
    if (days > 0) return `${days}d${hours % 24}h`;
    const remMins = mins % 60;
    return remMins ? `${hours}h${remMins}m` : `${hours}h`;
  };

  const sinceSync = () => {
    if (!lastSync) return L.dash;
    const sec = Math.max(0, Math.floor((Date.now() - lastSync) / 1000));
    if (sec < 60) return L.justNow;
    if (sec < 3600) return L.minutesAgo(Math.floor(sec / 60));
    return L.hoursAgo(Math.floor(sec / 3600));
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

    const hasData = Boolean(state);
    const stale = Boolean(error && hasData);

    // 刷新按钮在加载中禁用并转动
    for (const btn of host.querySelectorAll(".go-quota-refresh")) {
      btn.disabled = loading;
      btn.classList.toggle("is-busy", loading);
    }
    for (const btn of host.querySelectorAll(".go-quota-sync-btn")) btn.disabled = loading;

    const status = main.querySelector("[data-go-quota=status]");
    const rows = main.querySelector("[data-go-quota=rows]");
    const sync = main.querySelector("[data-go-quota=sync]");
    const estimate = main.querySelector("[data-go-quota=estimate]");
    const detailBody = detail.querySelector("[data-go-quota=detail-body]");
    if (!status || !rows || !sync || !estimate || !detailBody) return;

    rows.innerHTML = "";
    detailBody.innerHTML = "";
    sync.textContent = loading ? L.refreshing : L.lastSync(sinceSync());

    status.className = `go-quota-status ${!hasData && error ? "is-error" : stale ? "is-stale" : hasData ? "is-ok" : ""}`;
    status.textContent = !hasData && error ? L.error(error) : stale ? L.stale : hasData ? L.connected : L.connecting;
    if (stale) {
      const badge = document.createElement("span");
      badge.className = "go-quota-status-badge";
      badge.textContent = L.staleBadge;
      status.append(badge);
    }

    const monthlyLeft = remaining(state?.monthly);
    if (chip) {
      const chipColor = !hasData && error ? "var(--color-text-execution-output-error, #dc2626)" : colorFor(monthlyLeft ?? 0);
      chip.className = "go-quota-chip" + (!hasData && error ? " is-error" : monthlyLeft !== null && monthlyLeft <= 50 ? " is-warn" : "");
      const label = chip.querySelector("[data-go-quota=chip-label]");
      const value = chip.querySelector("[data-go-quota=chip-value]");
      if (label) label.textContent = L.chipLabel;
      if (value) {
        value.textContent = !hasData && error ? L.chipUnavailable : monthlyLeft === null ? L.leftNA : L.chipRemaining(Math.round(monthlyLeft));
        value.style.color = chipColor;
      }
    }

    if (!hasData) {
      const note = document.createElement("div");
      note.className = "go-quota-note";
      note.textContent = error ? L.unavailable(error) : L.loading;
      rows.append(note);
      detailBody.append(note.cloneNode(true));
      estimate.textContent = L.cycleUntil(L.dash, L.dash);
      estimate.title = L.resetAtUnknown;
      return;
    }

    for (const [key, label, fullLabel] of WINDOWS) {
      const meter = state[key];
      const left = remaining(meter);
      const color = colorFor(left ?? 0);
      const badge = levelFor(meter, left);
      const used = left === null ? null : Math.round((100 - left) * 10) / 10;
      const full = meter?.resetsAt ? L.resets(fullLabel, fullDate(meter.resetsAt)) : L.resetUnknown(fullLabel);

      const row = document.createElement("div");
      row.className = "go-quota-row";
      const top = document.createElement("div");
      top.className = "go-quota-row-top";
      const name = document.createElement("span");
      name.className = "go-quota-name";
      name.textContent = label;
      const right = document.createElement("span");
      right.className = "go-quota-right";
      if (badge) {
        const b = document.createElement("span");
        b.className = "go-quota-badge";
        b.style.color = color;
        b.textContent = badge;
        right.append(b);
      }
      const pct = document.createElement("span");
      pct.className = "go-quota-pct";
      pct.style.color = color;
      pct.textContent = left === null ? L.leftNA : L.left(Math.round(left));
      const time = document.createElement("span");
      time.className = "go-quota-time";
      time.textContent = `⏱ ${shortReset(meter?.resetsAt)}`;
      time.title = full;
      right.append(pct, time);
      top.append(name, right);

      const bar = document.createElement("div");
      bar.className = "go-quota-bar";
      bar.setAttribute("role", "progressbar");
      bar.setAttribute("aria-label", fullLabel);
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", "100");
      bar.setAttribute("aria-valuenow", left === null ? "0" : String(Math.round(left)));
      bar.setAttribute("aria-valuetext", left === null ? L.barTipNA(fullLabel) : L.barTip(fullLabel, left, used));
      bar.title = left === null ? L.barTipNA(fullLabel) : L.barTip(fullLabel, left, used);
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
      value.textContent = left === null ? L.dash : L.left(Math.round(left));
      head.append(title, value);
      const when = document.createElement("div");
      when.className = "go-quota-detail-when";
      when.textContent = meter?.resetsAt ? L.resetAt(fullDate(meter.resetsAt)) : L.resetAtUnknown;
      item.append(head, when);
      detailBody.append(item);
    }

    const monthlyReset = state.monthly?.resetsAt;
    const d = monthlyReset ? new Date(monthlyReset) : null;
    estimate.textContent = d && !Number.isNaN(d.getTime())
      ? L.cycleUntil(d.getMonth() + 1, d.getDate())
      : L.cycleUntil(L.dash, L.dash);
    estimate.title = monthlyReset ? L.cycleTitle(fullDate(monthlyReset)) : L.resetAtUnknown;
  };

  const refresh = async (force = false) => {
    if (loading) return;
    loading = true;
    paint();
    try {
      const res = await ctx.backend.call("usage", { force });
      if (res && res.error) {
        error = res.error;
      } else if (res) {
        state = res;
        error = null;
        lastSync = Date.now();
      } else {
        error = L.unavailable(L.dash);
      }
    } catch {
      error = "后台未响应";
    } finally {
      loading = false;
      paint();
    }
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
      .go-quota-refresh:hover:not(:disabled), .go-quota-collapse:hover {
        background: color-mix(in srgb, var(--codex-plus-text) 8%, transparent);
        color: var(--codex-plus-text, inherit);
      }
      .go-quota-refresh:disabled { opacity: .5; cursor: default; }
      .go-quota-refresh.is-busy svg { animation: go-quota-spin .9s linear infinite; }
      @keyframes go-quota-spin { to { transform: rotate(360deg); } }
      .go-quota-status { display: flex; align-items: center; gap: 6px; margin: 7px 0 9px; font-size: 12px; color: var(--codex-plus-text-secondary, inherit); }
      .go-quota-status::before { content: ""; width: 6px; height: 6px; border-radius: 999px; background: var(--codex-plus-text-tertiary, #999); flex: 0 0 auto; }
      .go-quota-status.is-ok::before { background: rgb(65, 118, 230); }
      .go-quota-status.is-error::before, .go-quota-status.is-stale::before { background: var(--color-text-execution-output-error, #dc2626); }
      .go-quota-status-badge { font-size: 10px; line-height: 14px; padding: 0 4px; border-radius: 4px; border: 1px solid var(--codex-plus-border-subtle, rgba(128,128,128,.3)); color: var(--codex-plus-text-tertiary, inherit); white-space: nowrap; }
      .go-quota-rows { display: grid; gap: 11px; }
      .go-quota-row { display: grid; gap: 5px; }
      .go-quota-row-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
      .go-quota-name { font-size: 12px; color: var(--codex-plus-text, inherit); }
      .go-quota-right { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
      .go-quota-pct { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
      .go-quota-badge { font-size: 10px; line-height: 14px; padding: 0 4px; border-radius: 4px; border: 1px solid currentColor; font-weight: 500; }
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
      .go-quota-sync-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--codex-plus-text) 7%, transparent); }
      .go-quota-sync-btn:disabled { opacity: .55; cursor: default; }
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
      .go-quota-detail-head { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; }
      .go-quota-detail-when { margin-top: 2px; font-size: 11px; font-variant-numeric: tabular-nums; color: var(--codex-plus-text-tertiary, inherit); }
      .go-quota-note { padding: 8px 0; font-size: 11px; color: var(--codex-plus-text-tertiary, inherit); }
      .go-quota-host[hidden], .go-quota-chip[hidden], [data-go-quota=main][hidden], [data-go-quota=detail][hidden] { display: none; }
      .go-quota-chip {
        display: flex; align-items: center; gap: 7px; width: 100%; box-sizing: border-box;
        margin: auto 8px 4px; padding: 4px 8px; border: 0; border-radius: 8px; background: transparent;
        color: var(--codex-plus-text, inherit); font-family: inherit; font-size: 12px; text-align: left;
        cursor: pointer;
      }
      .go-quota-chip:hover { background: color-mix(in srgb, var(--codex-plus-text) 5%, transparent); }
      .go-quota-chip::before { content: ""; width: 6px; height: 6px; border-radius: 999px; background: rgb(65, 118, 230); }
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
        collapse.title = L.collapse;
        collapse.setAttribute("aria-label", L.collapse);
        collapse.textContent = "⌄";
        collapse.addEventListener("click", (event) => {
          event.stopPropagation();
          setCollapsed(true);
        });
        const button = document.createElement("button");
        button.type = "button";
        button.className = "go-quota-refresh";
        button.title = L.refreshQuota;
        button.setAttribute("aria-label", L.refreshQuota);
        button.append(makeIcon());
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          refresh(true);
        });
        actions.append(collapse, button);
        return actions;
      };

      const chipEl = document.createElement("button");
      chipEl.type = "button";
      chipEl.setAttribute("data-codex-plus-ext", ID);
      chipEl.className = "go-quota-chip";
      chipEl.title = L.expand;
      chipEl.setAttribute("aria-label", L.expand);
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
      el.setAttribute("role", "region");
      el.setAttribute("aria-label", L.region);

      const main = document.createElement("div");
      main.setAttribute("data-go-quota", "main");

      const head = document.createElement("div");
      head.className = "go-quota-head";
      const headLeft = document.createElement("div");
      headLeft.className = "go-quota-head-left";
      const title = document.createElement("span");
      title.className = "go-quota-title";
      title.textContent = L.title;
      const domain = document.createElement("span");
      domain.className = "go-quota-domain";
      domain.textContent = "opencode.ai";
      headLeft.append(title, domain);
      head.append(headLeft, makeActions());

      const status = document.createElement("div");
      status.className = "go-quota-status";
      status.setAttribute("data-go-quota", "status");
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");

      const rows = document.createElement("div");
      rows.className = "go-quota-rows";
      rows.setAttribute("data-go-quota", "rows");

      const footer = document.createElement("div");
      footer.className = "go-quota-footer";
      const syncBtn = document.createElement("button");
      syncBtn.type = "button";
      syncBtn.className = "go-quota-sync-btn";
      syncBtn.textContent = L.refresh;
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
      details.textContent = L.details;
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
      back.textContent = L.back;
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

  ctx.effect(() => ctx.setInterval(() => { if (!document.hidden) refresh(); }, 60_000));
  ctx.effect(() => ctx.setInterval(() => paint(), 30_000));
  ctx.listen(document, "visibilitychange", () => { if (!document.hidden) refresh(); });
});
