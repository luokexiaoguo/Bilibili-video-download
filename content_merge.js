(async () => {
  // 防重复注入:同一页面每次点击"下载"都会重新注入本脚本。
  // 没有守卫的话,反复下载会叠加多个 overlay 和 window 监听器(内存泄漏)。
  if (window.__BILI_DRIVER_ACTIVE__) return;
  window.__BILI_DRIVER_ACTIVE__ = true;

  // ---- 清理/重置机制 ----
  // 守卫标记以前一旦置位就永不复位,导致同一页面第二次点下载静默失败
  // (脚本直接 return,什么都不发生),用户只能刷新页面。页面内下载按钮会
  // 让点第二次变得很常见,所以这里统一提供 teardown:
  //   1) 移除 overlay 与所有 window 监听器
  //   2) abort 掉未完成的下载
  //   3) 复位 __BILI_DRIVER_ACTIVE__
  // 对外暴露 window.__BILI_DRIVER_TEARDOWN__,供重新注入前主动拆除上一次。
  let _teardownFns = [];
  let _tornDown = false;
  // 下载进行中标记:页面按钮据此判断"再来一次"应该拒绝还是重开,
  // 避免第二次点击把正在跑的下载直接打断。
  window.__BILI_DRIVER_BUSY__ = true;
  const registerTeardown = (fn) => { _teardownFns.push(fn); };
  const teardown = () => {
    if (_tornDown) return;
    _tornDown = true;
    for (const fn of _teardownFns.splice(0)) { try { fn(); } catch (_) {} }
    window.__BILI_DRIVER_ACTIVE__ = false;
    window.__BILI_DRIVER_BUSY__ = false;
    try { delete window.__BILI_DRIVER_TEARDOWN__; } catch (_) { window.__BILI_DRIVER_TEARDOWN__ = null; }
  };
  window.__BILI_DRIVER_TEARDOWN__ = teardown;

  try {
    console.log("[BilibiliDownloader] Script started");

    const lang = window.__BILI_LANG__ || "zh";
    const preferHDR = window.__BILI_DOWN_PREF__?.preferHDR === true;
    console.log("[BilibiliDownloader] HDR Preference:", preferHDR ? "HDR" : "SDR");

    const T = {
      zh: {
        title: "B站离线舱",
        init: "初始化中...",
        cancel: "取消",
        close: "关闭",
        confirmCancel: "确定要取消下载吗？",
        parse: "正在解析视频信息...",
        parseErr: "解析出错",
        noInfo: "未找到视频流信息",
        noInfoDetail: "无法获取 DASH 格式地址，请确认视频是否有效或需要登录。",
        noTrack: "解析失败",
        noTrackDetail: "未找到有效的视频或音频轨道。",
        browserDl: "已调用浏览器下载",
        browserDlDetail: "请查看浏览器右上角下载列表",
        saving: "正在保存",
        dlFail: "下载失败",
        exportAudio: "正在导出音频...",
        dlDone: "下载完成",
        dlFailTitle: "下载失败",
        streamSave: "流式保存",
        coreLoad: "正在加载核心组件...",
        dlStep: "正在下载",
        merge: "正在合并...",
        saveFile: "保存文件中...",
        canceled: "已取消",
        stallDetect: "下载停滞，正在重试...",
        selectSaveRetry: "选择保存位置",
        securityRetryDetail: "浏览器要求重新选择保存位置（点击操作超时）",
        riskControl: "B站风控限流，请稍等 1-2 分钟再试",
        durlMode: "该视频为直链格式，直接下载视频文件（无独立音频轨）",
        audioFallbackDefaultDir: "（音频未能选择保存位置，已保存到浏览器默认下载目录）",
        bigFile: "大文件分轨下载",
        bigFileDetail: "文件较大，将分别下载视频和音频",
        bigFileConfirm: "视频较大（约 {size}），超出浏览器内存合并上限。\n\n是否分别下载视频、音频两个文件？（无需合并，下载后可直接用播放器播放或自行合并）",
        errTitle: "出错啦",
        yes: "确定",
        no: "取消",
        mergeFailDetail: "下载失败，是否尝试分别下载？",
        mergeFailConfirm: "合并失败: {msg}\n\n是否尝试分别下载已获取的视频/音频轨道？\n(如果不保存，已下载的数据将丢失)",
        oomDetail: "内存不足，无法合并。请分别下载视频和音频。",
        oomShort: "内存不足",
        mergeErrShort: "合并过程出错",
        video: "视频",
        audio: "音频",
        noStreamSave: "当前浏览器不支持流式保存",
        selectAudio: "请继续选择音频保存位置...",
        scriptFail: "脚本启动失败: ",
        multiPartDetected: "检测到多P视频，请选择要下载的分P",
        batchTitle: "批量下载 - 选择分集",
        batchSelectAll: "全选",
        batchBigHint: "共 {n} 项，已默认只勾选正片；预告 / 花絮 / 角色PV 等分区内容请手动勾选。",
        batchSelectNone: "全不选",
        batchStart: "开始下载",
        batchDl: "批量下载",
        batchPickDir: "请选择保存目录",
        batchPickDirHint: "选择一个文件夹，所有分集将保存到此目录",
        batchNoDir: "目录未选择",
        batchNoDirHint: "将使用浏览器默认下载目录逐个保存",
        batchDone: "批量完成",
        batchEpFail: "集失败",
        batchRetrying: "下载失败，正在重新获取地址后重试...",
        batchTooLarge: "文件较大，分轨保存",
        batchSplit: "改为分轨保存",
        batchNoCollection: "当前页面不是合集或多P，无法批量下载",
        batchDirAbortFallback: "未选择保存目录。\n\n是否改用浏览器默认下载目录逐个保存？\n（与单次下载大文件音频的保存方式一致）",
        batchDirRejectedFallback: "所选目录无法打开（可能是系统目录）。\n\n是否改用浏览器默认下载目录逐个保存？\n（与单次下载大文件音频的保存方式一致）",
        batchNoDirPickerFallback: "当前浏览器不支持目录选择。\n\n是否改用浏览器默认下载目录逐个保存？\n（与单次下载大文件音频的保存方式一致）",
        batchBlobTooLarge: "该集文件过大，无法在默认下载目录模式保存（会内存溢出），请选择目录后重试"
      },
      en: {
        title: "BiliDown",
        init: "Initializing...",
        cancel: "Cancel",
        close: "Close",
        confirmCancel: "Confirm cancel download?",
        parse: "Parsing video info...",
        parseErr: "Parse Error",
        noInfo: "Video info not found",
        noInfoDetail: "Cannot fetch DASH url. Please check video validity or login.",
        noTrack: "Parse Failed",
        noTrackDetail: "No valid video or audio track found.",
        browserDl: "Browser download started",
        browserDlDetail: "Check browser download list.",
        saving: "Saving ",
        dlFail: "Download Failed",
        exportAudio: "Exporting Audio...",
        dlDone: "Download Complete",
        dlFailTitle: "Download Failed",
        streamSave: "Stream Save",
        coreLoad: "Loading Core...",
        dlStep: "Downloading ",
        merge: "Merging...",
        saveFile: "Saving file...",
        canceled: "Canceled",
        stallDetect: "Download stalled, retrying...",
        selectSaveRetry: "Choose Save Location",
        securityRetryDetail: "Browser needs you to re-pick a save location (gesture expired)",
        riskControl: "Rate-limited by Bilibili. Please retry in 1-2 minutes.",
        durlMode: "Direct-link video format — downloading the video file directly (no separate audio track)",
        audioFallbackDefaultDir: "(Audio save location wasn't selected — saved to the browser default download dir)",
        bigFile: "Large File Split",
        bigFileDetail: "Large file — video and audio will be downloaded separately",
        bigFileConfirm: "This video is large (about {size}) and exceeds the in-browser merge limit.\n\nDownload video and audio as two separate files? (No merging needed — play directly or merge yourself afterwards)",
        errTitle: "Error",
        yes: "OK",
        no: "Cancel",
        mergeFailDetail: "Download failed. Try downloading separately?",
        mergeFailConfirm: "Merge failed: {msg}\n\nDownload fetched video/audio tracks separately?\n(Data will be lost if not saved)",
        oomDetail: "Out of memory — cannot merge. Please download video and audio separately.",
        oomShort: "Out of memory",
        mergeErrShort: "Merge error",
        video: "Video",
        audio: "Audio",
        noStreamSave: "Browser does not support stream save",
        selectAudio: "Select location for AUDIO file...",
        scriptFail: "Script failed to start: ",
        multiPartDetected: "Multi-part video detected. Select which part to download.",
        batchTitle: "Batch Download - Select Episodes",
        batchSelectAll: "Select All",
        batchBigHint: "{n} items — only main episodes are pre-selected; tick previews / extras / PVs manually.",
        batchSelectNone: "Select None",
        batchStart: "Start Download",
        batchDl: "Batching",
        batchPickDir: "Choose Save Folder",
        batchPickDirHint: "Select a folder; all episodes will be saved here",
        batchNoDir: "No folder selected",
        batchNoDirHint: "Will save each to browser default download dir",
        batchDone: "Batch Done",
        batchEpFail: "episodes failed",
        batchRetrying: "Failed, fetching a fresh URL and retrying...",
        batchTooLarge: "large file, saving tracks separately",
        batchSplit: "splitting instead",
        batchNoCollection: "Current page is not a collection/multi-part, cannot batch download",
        batchDirAbortFallback: "No save folder selected.\n\nUse browser default download dir instead?\n(Same as single-download large audio)",
        batchDirRejectedFallback: "Selected folder cannot be opened (may be a system dir).\n\nUse browser default download dir instead?\n(Same as single-download large audio)",
        batchNoDirPickerFallback: "Browser does not support folder selection.\n\nUse browser default download dir instead?\n(Same as single-download large audio)",
        batchBlobTooLarge: "This episode is too large for default-dir mode (would OOM). Please select a folder and retry."
      }
    }[lang];

    // ============================================================
    // 1. Overlay UI Component
    // ============================================================
    const overlay = (() => {
      const el = document.createElement("div");
      el.id = "bili-download-overlay";
      el.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;background:rgba(0,0,0,0.85);color:#fff;font:14px/1.6 system-ui,sans-serif;padding:16px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.5);min-width:260px;max-width:360px;user-select:none;cursor:move;";

      let isDrag = false, sx, sy, il, it;
      const onMouseDown = e => {
        if (e.target.tagName === "BUTTON") return;
        isDrag = true; sx = e.clientX; sy = e.clientY;
        const r = el.getBoundingClientRect(); il = r.left; it = r.top;
        el.style.right = "auto"; el.style.bottom = "auto";
        el.style.left = il + "px"; el.style.top = it + "px";
        e.preventDefault();
      };
      const onMouseMove = e => { if (!isDrag) return; el.style.left = (il + e.clientX - sx) + "px"; el.style.top = (it + e.clientY - sy) + "px"; };
      const onMouseUp = () => isDrag = false;
      el.addEventListener("mousedown", onMouseDown);
      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);

      const titleDiv = document.createElement("div");
      titleDiv.style.cssText = "font-weight:bold;margin-bottom:8px;border-bottom:1px solid rgba(255,255,255,0.2);padding-bottom:4px;";
      titleDiv.textContent = T.title;
      el.appendChild(titleDiv);

      const stepDiv = document.createElement("div");
      el.appendChild(stepDiv);

      const barCon = document.createElement("div");
      barCon.style.cssText = "margin-top:8px;height:6px;background:rgba(255,255,255,0.2);border-radius:3px;overflow:hidden;";
      const barDiv = document.createElement("div");
      barDiv.style.cssText = "height:100%;width:0%;background:#00aeec;transition:width 0.2s;";
      barCon.appendChild(barDiv);
      el.appendChild(barCon);

      const detailDiv = document.createElement("div");
      detailDiv.style.cssText = "margin-top:8px;font-size:12px;opacity:0.8;word-break:break-all;";
      el.appendChild(detailDiv);

      // 批量进度元素(默认隐藏,setBatchMode 启用)
      const batchInfoDiv = document.createElement("div");
      batchInfoDiv.style.cssText = "margin-top:6px;font-size:12px;color:#4cc9f0;display:none;";
      el.appendChild(batchInfoDiv);
      const batchBarCon = document.createElement("div");
      batchBarCon.style.cssText = "margin-top:4px;height:4px;background:rgba(255,255,255,0.15);border-radius:2px;overflow:hidden;display:none;";
      const batchBarDiv = document.createElement("div");
      batchBarDiv.style.cssText = "height:100%;width:0%;background:#4cc9f0;transition:width 0.3s;";
      batchBarCon.appendChild(batchBarDiv);
      el.appendChild(batchBarCon);

      const btnArea = document.createElement("div");
      btnArea.style.cssText = "margin-top:12px;display:flex;justify-content:flex-end;gap:10px;";
      el.appendChild(btnArea);

      const mkBtn = (txt, color, onClk) => {
        const b = document.createElement("button");
        b.textContent = txt;
        b.style.cssText = "background:transparent;border:none;color:" + color + ";cursor:pointer;font-size:12px;padding:0;text-decoration:underline;";
        b.onclick = onClk;
        return b;
      };

      const cancelBtn = mkBtn(T.cancel, "#ff6b6b", () => { if (confirm(T.confirmCancel)) { controller.abort(); teardown(); } });
      btnArea.appendChild(cancelBtn);
      document.body.appendChild(el);

      const my = {};
      my.remove = () => {
        if (my._removed) return;
        try { const rt = document.getElementById('bd-review-toast'); if (rt) rt.remove(); } catch (_) {}
        my._removed = true;
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
        try { el.remove(); } catch (_) {}
      };
      // 外部 teardown 时也要摘掉 DOM
      registerTeardown(my.remove);
      return {
        // 公开的 remove = 完整拆卸(含守卫复位),这样任何结束路径都能再次下载
        remove: () => teardown(),
        setStep: t => { stepDiv.textContent = t; },
        setProgress: p => { barDiv.style.width = Math.max(0, Math.min(100, p)) + "%"; },
        setDetail: t => { detailDiv.textContent = t; },
        addBtn: (txt, onClk) => {
          const b = mkBtn(txt, "#4cc9f0", onClk);
          b.style.cssText = "margin-right:8px;text-decoration:none;background:rgba(255,255,255,0.1);padding:2px 8px;border-radius:4px;";
          btnArea.insertBefore(b, cancelBtn);
          return b;
        },
        done: () => {
          // 下载已结束:不再 busy,允许用户马上再下一次
          window.__BILI_DRIVER_BUSY__ = false;
          cancelBtn.textContent = T.close;
          cancelBtn.style.cssText = "background:transparent;border:none;color:#fff;cursor:pointer;font-size:12px;padding:0;text-decoration:none;";
          cancelBtn.onclick = () => teardown();
        },
        // In-page confirmation. MUST be used instead of window.confirm() whenever a
        // file picker follows: a click on a real DOM button grants transient user
        // activation, whereas the OK click of a native confirm() dialog does NOT —
        // so any showSaveFilePicker() after confirm() fails with SecurityError.
        ask: (msg, okTxt, noTxt) => new Promise(resolve => {
          const box = document.createElement("div");
          box.style.cssText = "margin-top:10px;padding:8px;background:rgba(255,255,255,0.08);border-radius:6px;";
          const p = document.createElement("div");
          p.style.cssText = "font-size:12px;white-space:pre-wrap;margin-bottom:8px;line-height:1.5;";
          p.textContent = msg;
          box.appendChild(p);
          const row = document.createElement("div");
          row.style.cssText = "display:flex;justify-content:flex-end;gap:10px;";
          const okB = document.createElement("button");
          okB.textContent = okTxt;
          okB.style.cssText = "background:#00aeec;border:none;color:#fff;cursor:pointer;font-size:12px;padding:4px 14px;border-radius:4px;";
          const noB = document.createElement("button");
          noB.textContent = noTxt;
          noB.style.cssText = "background:rgba(255,255,255,0.15);border:none;color:#fff;cursor:pointer;font-size:12px;padding:4px 14px;border-radius:4px;";
          const finish = v => { try { box.remove(); } catch (_) {} resolve(v); };
          okB.onclick = () => finish(true);
          noB.onclick = () => finish(false);
          row.appendChild(okB); row.appendChild(noB);
          box.appendChild(row);
          el.insertBefore(box, btnArea);
        }),
        resetCancel: () => {
          cancelBtn.textContent = T.cancel;
          cancelBtn.style.cssText = "background:transparent;border:none;color:#ff6b6b;cursor:pointer;font-size:12px;padding:0;text-decoration:underline;";
          cancelBtn.onclick = () => { if (confirm(T.confirmCancel)) { controller.abort(); teardown(); } };
        },
        // 批量模式:显示总进度信息 + 总进度条
        setBatchMode: (on) => {
          batchInfoDiv.style.display = on ? "block" : "none";
          batchBarCon.style.display = on ? "block" : "none";
        },
        setBatchInfo: (txt) => { batchInfoDiv.textContent = txt; },
        setBatchProgress: (p) => { batchBarDiv.style.width = Math.max(0, Math.min(100, p)) + "%"; }
      };
    })();

    const _onDownStatus = e => { if (e.detail) window.dispatchEvent(new CustomEvent("BILI_BRIDGE_STATUS_UPDATE", { detail: e.detail })); };
    window.addEventListener("BILI_DOWN_STATUS", _onDownStatus);
    registerTeardown(() => window.removeEventListener("BILI_DOWN_STATUS", _onDownStatus));

    const controller = new AbortController();
    const signal = controller.signal;

    // ============================================================
    // 2. Utilities
    // ============================================================
    const fetchWithTimeout = async (url, opts = {}) => {
      const ctrl = new AbortController();
      const id = setTimeout(() => ctrl.abort(), opts.timeout || 8000);
      try { const r = await fetch(url, { ...opts, signal: ctrl.signal }); clearTimeout(id); return r; }
      catch (e) { clearTimeout(id); throw e; }
    };

    const fmtBytes = n => {
      if (!n && n !== 0) return "";
      const u = ["B","KB","MB","GB"]; let i = 0, v = n;
      while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
      return v.toFixed(1) + " " + u[i];
    };

    // ============================================================
    // 2a. CDN host allowlist (must match rules.json 1001/1002)
    // Previews and some long-tail content are served through a chain:
    //   upos-*.bilivideo.com --302--> zz*.yirujs.com (China Mobile CDN)
    // rules.json injects the Referer only for the hosts listed there. A
    // redirect to any other host loses that header and the CDN answers
    // 403. Listing them here lets the download loop detect "this mirror
    // bounced me somewhere the rules cannot cover" and try the next one.
    // ============================================================
    const CDN_ALLOWED_HOSTS = ['bilivideo.com', 'bilivideo.cn', 'hdslb.com', 'yirujs.com'];
    const isAllowedCdnHost = (u) => {
      try {
        const h = new URL(u, location.href).hostname;
        return CDN_ALLOWED_HOSTS.some(d => h === d || h.endsWith('.' + d));
      } catch (_) { return true; }   // unparseable → don't skip on a guess
    };
    const redirectedSomewhereUnknown = (res, requestedUrl) => {
      const finalUrl = res && res.url;
      if (!finalUrl || finalUrl === requestedUrl) return null;
      return isAllowedCdnHost(finalUrl) ? null : finalUrl;
    };

    // Normalise the two non-DASH payload shapes into one flat URL list.
    //   [ { url, backup_url } ]                          — legacy `durl`
    //   [ { quality, durl: [ { url, backup_url } ] } ]    — current `durls`
    // Every URL is kept (all qualities, all backups) so a dead mirror just
    // falls through to the next entry.
    const collectDirectUrls = (data) => {
      const out = [];
      const push = (u) => { if (u && !out.includes(u)) out.push(u); };
      const walk = (entry) => {
        if (!entry || typeof entry !== 'object') return;
        push(entry.url); push(entry.baseUrl); push(entry.base_url);
        for (const b of (entry.backup_url || entry.backupUrl || [])) push(b);
        if (Array.isArray(entry.durl)) entry.durl.forEach(walk);
      };
      if (Array.isArray(data)) data.forEach(walk);
      else walk(data);
      return out;
    };

    // ============================================================
    // 2b. Stalled-read watchdog
    // CDN connections occasionally hang: no data, no error, no end —
    // reader.read() then pends forever and the download "freezes".
    // raceRead wraps each read with an idle timeout; on stall it cancels
    // the body so the caller's URL-retry loop can try the next mirror.
    // ============================================================
    const STALL_TIMEOUT_MS = 60000; // no bytes for 60s = stalled
    const raceRead = (reader, timeoutMs = STALL_TIMEOUT_MS) => {
      let timer = null;
      return new Promise((resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error("READ_STALLED"));
          try { reader.cancel().catch(() => {}); } catch (_) {}
        }, timeoutMs);
        reader.read().then(
          v => { clearTimeout(timer); resolve(v); },
          e => { clearTimeout(timer); reject(e); }
        );
      });
    };

    // ============================================================
    // 3. Multi-Part Selector
    // ============================================================
    // Cheese (paid course) pages are rendered from a Pinia store, not the
    // classic __INITIAL_STATE__: window.__EduPlayPiniaState__ is a JSON
    // *string* holding { index: { viewInfo, epList, currentEp, ... } }.
    // Everything that read __INITIAL_STATE__ for cheese got empty values,
    // so batch download on a course always claimed "not a collection" and
    // single-episode resolve fell back to a dead API (p/web/view/view 404).
    const getCheeseState = () => {
      try {
        let raw = window.__EduPlayPiniaState__;
        if (!raw) return null;
        if (typeof raw === 'string') raw = JSON.parse(raw);
        return (raw && raw.index) || raw || null;
      } catch (_) { return null; }
    };

    const getMultiPartInfo = () => {
      try {
        const st = window.__INITIAL_STATE__ || {};
        // 普通视频多P：videoData.pages
        let pages = (st.videoData || {}).pages || [];
        // 番剧/电影/电视剧：epList 或 mediaInfo.episodes
        if (!pages.length && st.epList?.length) {
          pages = st.epList.map((ep) => ({ part: ep.title || ep.long_title || '', cid: ep.cid, epId: ep.id }));
        }
        if (!pages.length && st.mediaInfo?.episodes?.length) {
          pages = st.mediaInfo.episodes.map((ep) => ({ part: ep.title || ep.long_title || '', cid: ep.cid, epId: ep.id }));
        }
        // Cheese course: the episode list lives in the Pinia store instead.
        // Keep isCheese so resolveEpisodeDash routes to the pugv endpoint.
        if (!pages.length) {
          const cz = getCheeseState();
          if (cz?.epList?.length) {
            pages = cz.epList.map((ep) => ({ part: ep.title || ep.long_title || '', cid: ep.cid, epId: ep.id, isCheese: true }));
          }
        }
        // UGC合集（用户创建的合集）：每集是独立 BV，必须保留 ep.bvid，
        // 否则批量下载会退回用页面入口 BV 请求 playurl → bvid/cid 不匹配 → 412。
        // 合集可能拆成多个 section，优先展开 sections[].episodes，否则退回 episodes。
        if (!pages.length) {
          const ugs = st.videoData?.ugc_season;
          const ugcEps = [];
          if (ugs?.sections?.length) {
            for (const sec of ugs.sections) for (const ep of (sec.episodes || [])) ugcEps.push(ep);
          } else if (ugs?.episodes?.length) {
            ugcEps.push(...ugs.episodes);
          }
          if (ugcEps.length) {
            pages = ugcEps.map((ep) => ({ part: ep.title || '', cid: ep.cid, bvid: ep.bvid }));
          }
        }
        // 系列视频：videoData.series.list（同样是独立 BV）
        if (!pages.length && st.videoData?.series?.list?.length) {
          pages = st.videoData.series.list.map((ep) => ({ part: ep.title || '', cid: ep.cid, bvid: ep.bvid }));
        }
        if (pages.length > 1) {
          const p = parseInt(new URLSearchParams(location.search).get('p') || '1', 10) - 1;
          return { pages, currentIndex: Math.min(p, pages.length - 1) };
        }
      } catch (_) {}
      return null;
    };

    const showPartSelector = (pages, currentIndex) => {
      return new Promise(resolve => {
        const c = document.createElement("div");
        c.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:2147483647;display:flex;align-items:center;justify-content:center;";
        const box = document.createElement("div");
        box.style.cssText = "background:#1f1f1f;color:#fff;padding:24px;border-radius:12px;min-width:320px;max-width:480px;max-height:80vh;overflow:auto;font-family:system-ui,sans-serif;";
        const t = document.createElement("h3");
        t.textContent = T.multiPartDetected;
        t.style.cssText = "margin:0 0 16px 0;color:#FB7299;";
        box.appendChild(t);
        const list = document.createElement("div");
        list.style.cssText = "max-height:400px;overflow-y:auto;";
        pages.forEach((p, i) => {
          const n = p.part || p.title || `P${i+1}`;
          const b = document.createElement("button");
          b.textContent = `${i+1}. ${n}`;
          b.style.cssText = `display:block;width:100%;padding:10px 12px;margin-bottom:8px;background:${i===currentIndex?'#FB7299':'#2d2d2d'};color:#fff;border:none;border-radius:6px;text-align:left;cursor:pointer;font-size:13px;font-weight:${i===currentIndex?'bold':'normal'};`;
          b.onclick = () => { c.remove(); resolve({ index: i, page: p }); };
          list.appendChild(b);
        });
        const cb = document.createElement("button");
        cb.textContent = T.cancel;
        cb.style.cssText = "display:block;width:100%;padding:8px 16px;margin-top:8px;background:transparent;border:1px solid #666;color:#aaa;border-radius:6px;cursor:pointer;";
        cb.onclick = () => { c.remove(); resolve(null); };
        box.appendChild(list); box.appendChild(cb); c.appendChild(box); document.body.appendChild(c);
      });
    };

    // ============================================================
    // 3b. Batch Episode Selector (多选)
    // ============================================================
    const showBatchSelector = (pages, currentIndex) => {
      return new Promise(resolve => {
        const c = document.createElement("div");
        c.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.7);z-index:2147483647;display:flex;align-items:center;justify-content:center;";
        const box = document.createElement("div");
        box.style.cssText = "background:#1f1f1f;color:#fff;padding:24px;border-radius:12px;min-width:340px;max-width:520px;max-height:85vh;overflow:auto;font-family:system-ui,sans-serif;";
        const t = document.createElement("h3");
        t.textContent = T.batchTitle;
        t.style.cssText = "margin:0 0 12px 0;color:#FB7299;";
        box.appendChild(t);

        // 顶部全选/全不选按钮行
        const topRow = document.createElement("div");
        topRow.style.cssText = "display:flex;gap:8px;margin-bottom:12px;";
        const setAll = (v) => { list.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = v); };
        const btnAll = document.createElement("button");
        btnAll.textContent = T.batchSelectAll; btnAll.style.cssText = "flex:1;padding:6px 10px;background:#2d2d2d;color:#fff;border:1px solid #444;border-radius:6px;cursor:pointer;font-size:12px;";
        btnAll.onclick = () => setAll(true);
        const btnNone = document.createElement("button");
        btnNone.textContent = T.batchSelectNone; btnNone.style.cssText = "flex:1;padding:6px 10px;background:#2d2d2d;color:#fff;border:1px solid #444;border-radius:6px;cursor:pointer;font-size:12px;";
        btnNone.onclick = () => setAll(false);
        topRow.appendChild(btnAll); topRow.appendChild(btnNone);
        box.appendChild(topRow);

        const list = document.createElement("div");
        list.style.cssText = "max-height:380px;overflow-y:auto;";
        // 默认勾选策略：列表不大时全选；番剧合集把正片和分区（预告/花絮/
        // 角色PV/番外）拼在一起后动辄上千项，此时只默认勾选没有分区前缀的
        // 正片，避免用户点一下「批量下载」就误下上千个花絮。
        const AUTO_ALL_LIMIT = 60;
        const defaultAll = pages.length <= AUTO_ALL_LIMIT;
        if (!defaultAll) {
          const hint = document.createElement("div");
          hint.textContent = T.batchBigHint || `共 ${pages.length} 项，已默认只勾选正片；分区内容（预告/花絮等）请手动勾选。`;
          hint.style.cssText = "margin-bottom:10px;padding:8px 10px;background:rgba(251,114,153,0.10);color:#FB7299;border-radius:6px;font-size:12px;line-height:1.5;";
          box.appendChild(hint);
        }
        pages.forEach((p, i) => {
          const row = document.createElement("label");
          row.style.cssText = `display:flex;align-items:center;gap:8px;padding:8px 10px;margin-bottom:6px;background:${i===currentIndex?'rgba(251,114,153,0.12)':'#2d2d2d'};border-radius:6px;cursor:pointer;font-size:13px;`;
          const cb = document.createElement("input");
          cb.type = "checkbox";
          // 分区项标题形如「预告·第5集预告」，含分隔符即视为分区内容
          const isSection = /[·]/.test(String(p.part || p.title || ""));
          cb.checked = defaultAll || !isSection;
          cb.style.cssText = "accent-color:#FB7299;width:16px;height:16px;";
          const n = p.part || p.title || `P${i+1}`;
          const span = document.createElement("span");
          span.textContent = `${i+1}. ${n}`; span.style.cssText = "flex:1;word-break:break-all;";
          row.appendChild(cb); row.appendChild(span); list.appendChild(row);
        });
        box.appendChild(list);

        const startBtn = document.createElement("button");
        startBtn.textContent = T.batchStart;
        startBtn.style.cssText = "display:block;width:100%;padding:10px 16px;margin-top:12px;background:#FB7299;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600;font-size:14px;";
        const doStart = () => {
          const selected = [];
          list.querySelectorAll('input[type=checkbox]').forEach((cb, i) => { if (cb.checked) selected.push(i); });
          c.remove(); resolve(selected.length ? selected : null);
        };
        startBtn.onclick = doStart;
        const cancelBtn = document.createElement("button");
        cancelBtn.textContent = T.cancel;
        cancelBtn.style.cssText = "display:block;width:100%;padding:8px 16px;margin-top:8px;background:transparent;border:1px solid #666;color:#aaa;border-radius:6px;cursor:pointer;";
        cancelBtn.onclick = () => { c.remove(); resolve(null); };
        box.appendChild(startBtn); box.appendChild(cancelBtn);
        c.appendChild(box); document.body.appendChild(c);
      });
    };

    // ============================================================
    // 3c. 获取合集分集列表(用于批量下载)
    // 对于 UGC 合集,页面 __INITIAL_STATE__ 可能只有入口 BV 的信息,
    // 需要调 view 接口拿完整 ugc_season.sections[].episodes 列表。
    // 返回 { episodes: [{cid,bvid?,epId?,title,isBangumi?,isCheese?}], title }
    // title = 合集名(不是当前播放集标题),用于文件命名
    // ============================================================
    let _batchCollectionTitle = null; // getCollectionEpisodes 写入,runBatch 读取
    const getCollectionEpisodes = async () => {
      _batchCollectionTitle = null;
      // 优先用页面上已有的多P信息(普通多P/番剧 epList 等已在 getMultiPartInfo 里解析)
      const mpi = getMultiPartInfo();
      if (mpi?.pages?.length > 1) {
        // 合集名:UGC合集用 ugc_season.title;普通多P用 videoData.title(视频本身);番剧用 mediaInfo.title
        try {
          const st = window.__INITIAL_STATE__ || {};
          _batchCollectionTitle = st.videoData?.ugc_season?.title
            || st.videoData?.title
            || st.mediaInfo?.title
            || null;
        } catch (_) {}
        if (!_batchCollectionTitle) {
          // Cheese: the course title only exists in the Pinia store.
          try {
            const cz = getCheeseState();
            _batchCollectionTitle = (cz && cz.viewInfo && cz.viewInfo.title) || null;
          } catch (_) {}
        }
        // bvid:UGC合集/系列每集是独立 BV(getMultiPartInfo 已带上);
        // 普通多P/番剧没有 per-page bvid,交给 resolveEpisodeDash 用页面 BV。
        // Carry the isCheese flag through: without it the cheese route in
        // resolveEpisodeDash never fires and the request goes to x/player.
        return mpi.pages.map((p, i) => ({
          cid: String(p.cid || ''), bvid: p.bvid || undefined, epId: p.epId,
          title: p.part || p.title || `P${i+1}`,
          ...(p.isCheese ? { isCheese: true } : {}),
        }));
      }
      // UGC 合集/series:页面 __INITIAL_STATE__ 可能没展开完整列表,
      // 调 view 接口拿 ugc_season.sections[].episodes 或 series
      try {
        const m = location.pathname.match(/\/video\/(BV[\w]+)/i);
        if (m) {
          const bvid = m[1];
          const r = await fetchWithTimeout(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, { credentials: "include" });
          const j = await r.json();
          const d = j?.data || {};
          const eps = [];
          // ugc_season:合集(每个分集是独立 BV)
          if (d.ugc_season?.sections?.length) {
            // 合集名:ugc_season.title 是合集名(如"世界奇葩史"),不是某集标题
            _batchCollectionTitle = d.ugc_season.title || d.title || null;
            for (const s of d.ugc_season.sections) {
              for (const ep of (s.episodes || [])) {
                // UGC 合集每集是独立 BV,bvid 必须用 ep.bvid(不能合集入口 BV)
                eps.push({ cid: String(ep.cid||''), bvid: ep.bvid || undefined, epId: ep.id, title: ep.title || '' });
              }
            }
            if (eps.length > 1) {
              console.log('[Batch] UGC season:', _batchCollectionTitle, '| episodes:', eps.length, '| first ep bvid:', eps[0].bvid, 'cid:', eps[0].cid);
              return eps;
            }
          }
          // series:视频集合
          if (!eps.length && d.series?.list?.length) {
            _batchCollectionTitle = d.series?.title || d.title || null;
            for (const it of d.series.list) {
              eps.push({ cid: String(it.cid||''), bvid: it.bvid || undefined, epId: undefined, title: it.title || '' });
            }
            if (eps.length > 1) return eps;
          }
          // 普通多P(view 接口的 pages,兜底,如果页面 __INITIAL_STATE__ 没解析到)
          if (!eps.length && d.pages?.length > 1) {
            _batchCollectionTitle = d.title || null;
            d.pages.forEach((p, i) => eps.push({ cid: String(p.cid||''), bvid: bvid, epId: undefined, title: p.part || `P${i+1}` }));
          }
          if (eps.length > 1) return eps;
        }
      } catch (_) {}
      // 番剧 ss 季
      try {
        const ss = location.pathname.match(/\/bangumi\/play\/ss(\d+)/i);
        const epMatch = location.pathname.match(/\/bangumi\/play\/ep(\d+)/i);
        if (ss || epMatch) {
          let r;
          if (ss) {
            r = await fetchWithTimeout(`https://api.bilibili.com/pgc/view/web/season?season_id=${ss[1]}`);
          } else {
            // ep 入口:先拿 season_id
            const er = await fetchWithTimeout(`https://api.bilibili.com/pgc/view/web/season?ep_id=${epMatch[1]}`);
            const ej = await er.json();
            const sid = ej?.result?.season_id;
            if (!sid) return null;
            r = await fetchWithTimeout(`https://api.bilibili.com/pgc/view/web/season?season_id=${sid}`);
          }
          const j = await r.json();
          _batchCollectionTitle = j?.result?.title || j?.result?.season_title || null;
          // 正片 + 全部分区（预告 / 花絮 / 角色PV / 番外…）。
          // 以前只在 episodes 为空时才看 sections，导致预告类内容在批量里
          // 永远拿不到——用户在页面上能单独下某一集预告，批量却看不到它。
          // section 顺序放在正片之后，并把分区名并进标题，方便区分。
          const eps = [];
          const pushEp = (ep, sectionTitle) => {
            const t = ep.title || ep.long_title || '';
            eps.push({
              cid: String(ep.cid || ''), bvid: ep.bvid, epId: ep.id,
              title: sectionTitle ? `${sectionTitle}·${t}` : t,
              isBangumi: true,
            });
          };
          for (const ep of ((j?.result || {}).episodes || [])) pushEp(ep);
          for (const sec of (j?.result?.sections || [])) {
            for (const ep of (sec.episodes || [])) pushEp(ep, sec.title);
          }
          if (eps.length > 1) return eps;
        }
      } catch (_) {}
      // cheese 课程：状态在 __EduPlayPiniaState__ 里（见 getCheeseState）
      try {
        const cheese = location.pathname.match(/\/cheese\/play\/ep(\d+)/i);
        if (cheese) {
          const cz = getCheeseState();
          if (cz) {
            _batchCollectionTitle = (cz.viewInfo && cz.viewInfo.title)
              || (cz.currentEp && cz.currentEp.title) || null;
            // epList is flat; sections carry the same episodes grouped by range.
            const list = (cz.epList && cz.epList.length) ? cz.epList : [];
            const eps = list.map(ep => ({
              cid: String(ep.cid || ''), bvid: ep.bvid, epId: ep.id,
              title: ep.title || ep.long_title || '', isCheese: true,
            }));
            if (eps.length > 1) return eps;
          }
          // Fall back to the old location in case a future page restores it.
          const st = window.__INITIAL_STATE__ || {};
          _batchCollectionTitle = st.videoData?.title || st.epInfo?.title || null;
          const eps = (st.epList || []).map(ep => ({ cid: String(ep.cid||''), bvid: ep.bvid, epId: ep.id, title: ep.title || ep.long_title || '', isCheese: true }));
          if (eps.length > 1) return eps;
        }
      } catch (_) {}
      return null;
    };

    // ============================================================
    // 3d. 取单集标题(用于批量命名,尽量取视频标题而非网页标题)
    // ============================================================
    const getEpTitle = async (ep) => {
      if (ep.title) return ep.title;
      try {
        if (ep.bvid) {
          const r = await fetchWithTimeout(`https://api.bilibili.com/x/web-interface/view?bvid=${ep.bvid}`, { credentials: "include" });
          const j = await r.json();
          if (j?.data?.title) return j.data.title;
        }
      } catch (_) {}
      return `ep${ep.epId || ep.cid || 'unknown'}`;
    };

    // ============================================================
    // 3e. 取单集 dash(批量专用)
    // 关键:UGC 合集每集是独立 BV,必须用该集自己的 bvid+cid 请求 playurl,
    // 不能用 resolveBilibili(它回退到 getBvid() 拿的是当前页面 BV)。
    // ============================================================
    const resolveEpisodeDash = async (ep) => {
      const cid = ep.cid ? String(ep.cid) : undefined;
      const epId = ep.epId ? String(ep.epId) : undefined;
      const bvid = ep.bvid; // UGC 合集:每集独立 BV;普通多P:undefined → 用页面 BV

      if (!cid && !epId) return null;

      // 番剧/影视:用 pgc playurl(epId + cid)
      if (epId && (location.pathname.includes('/bangumi/play/') || ep.isBangumi)) {
        try {
          let u = `https://api.bilibili.com/pgc/player/web/playurl?qn=120&fnval=4048&fourk=1`;
          if (epId) u += `&ep_id=${epId}`;
          if (cid) u += `&cid=${cid}`;
          const pr = await fetchWithTimeout(u, { credentials: "include" });
          const pj = await pr.json();
          const d = extractDash(pj);
          if (d) return d;
        } catch (_) {}
      }

      // cheese 课程 —— 端点已变更：p/player/playurl 现返回 404 的 HTML，
      // 现行接口是 pugv/player/web/playurl，且必须带 ep_id（只给 cid 会
      // -400 参数错误）。
      if (ep.isCheese && (epId || cid)) {
        try {
          const u = `https://api.bilibili.com/pugv/player/web/playurl?qn=120&fnval=4048&fourk=1`
            + (epId ? `&ep_id=${epId}` : '')
            + (cid ? `&cid=${cid}` : '');
          const pr = await fetchWithTimeout(u, { credentials: "include" });
          const pj = await pr.json();
          const d = extractDash(pj);
          if (d) return d;
        } catch (_) {}
      }

      // 普通视频 / UGC 合集:用该集自己的 bvid(如果有),否则用页面 bvid
      if (cid) {
        const useBvid = bvid || (location.pathname.match(/\/video\/(BV[\w]+)/i) || [])[1];
        if (useBvid) {
          try {
            const pr = await fetchWithTimeout(`https://api.bilibili.com/x/player/playurl?cid=${cid}&bvid=${useBvid}&qn=120&fnval=4048&fourk=1`, { credentials: "include" });
            const pj = await pr.json();
            const d = extractDash(pj);
            if (d) return d;
          } catch (_) {}
        }
      }

      // 最后兜底:复用 resolveBilibili(可能 bvid 不对,但总比没有强)
      return await resolveBilibili(cid, epId);
    };

    // ============================================================
    // 4. Bilibili API
    // ============================================================
    
    // 获取当前视频的 cid，优先使用最新的播放器数据
    const getCurrentVideoCid = () => {
      // 方法1: 从 __playinfo_state__ 获取（播放器切换时的实时数据）
      try {
        const pis = window.__playinfo_state__ || window.playinfo_state;
        if (pis?.cid) return { cid: String(pis.cid), source: 'playinfo_state' };
        if (pis?.videoData?.cid) return { cid: String(pis.videoData.cid), source: 'playinfo_state.videoData' };
      } catch (_) {}
      
      // 方法2: 从 __playinfo__ 获取（页面嵌入的数据）
      // SSR 番剧页（预告/花絮分区的 ep）把数据放在 result.arc 下，
      // 顶层没有 cid —— 这是 page_type=bangumi 且未走 SPA 渲染时的形态。
      try {
        const pi = window.__playinfo__ || window.playinfo;
        if (pi?.cid) return { cid: String(pi.cid), source: 'playinfo' };
        if (pi?.data?.cid) return { cid: String(pi.data.cid), source: 'playinfo.data' };
        const arc = pi && (pi.arc
          || (pi.result && pi.result.arc)
          || (pi.data && pi.data.result && pi.data.result.arc));
        if (arc && arc.cid) return { cid: String(arc.cid), source: 'playinfo.arc' };
      } catch (_) {}
      
      // 方法3: 从 DOM 中提取 window.__playinfo__
      try {
        const m = document.body.innerHTML.match(/window\.__playinfo__\s*=\s*({.*?})(?:;|\n)/);
        if (m) { const d = JSON.parse(m[1]); if (d.cid) return { cid: String(d.cid), source: 'dom_playinfo' }; if (d.data?.cid) return { cid: String(d.data.cid), source: 'dom_playinfo.data' }; }
      } catch (_) {}
      
      // 方法4: 从 player 元素获取 cid
      try {
        const player = document.querySelector('#player_module, .bpx-player-container, #bilibili-player');
        if (player) {
          const cid = player.getAttribute('data-cid') || player.dataset?.cid;
          if (cid) return { cid: String(cid), source: 'player_element' };
        }
      } catch (_) {}
      
      // 方法5: 从 __INITIAL_STATE__ 获取（兜底）
      try {
        const st = window.__INITIAL_STATE__ || {};
        if (st.cid) return { cid: String(st.cid), source: 'initial_state' };
        if (st.videoData?.cid) return { cid: String(st.videoData.cid), source: 'initial_state.videoData' };
      } catch (_) {}

      // 方法6: cheese 课程页面 —— 状态在 __EduPlayPiniaState__（见 getCheeseState）
      try {
        const cz = getCheeseState();
        const ce = cz && cz.currentEp;
        if (ce && ce.cid) return { cid: String(ce.cid), source: 'edu_pinia' };
      } catch (_) {}

      return null;
    };

    const getBvid = async () => {
      const m = location.pathname.match(/\/video\/(BV[\w]+)/i);
      if (m) {
        const pi = parseInt(new URLSearchParams(location.search).get('p') || '1', 10) - 1;
        let pc = null, pt = null;
        try {
          const pg = (window.__INITIAL_STATE__?.videoData || {}).pages || [];
          if (pg[pi]) { pc = pg[pi].cid; pt = pg[pi].part || pg[pi].title; }
        } catch (_) {}
        return { bvid: m[1], cid: pc, pageIndex: pi, pageTitle: pt };
      }

      const ep = location.pathname.match(/\/bangumi\/play\/ep(\d+)/i);
      if (ep) {
        const eid = ep[1];
        // Preview pages are server-rendered and ship NO __INITIAL_STATE__.
        // They do expose the current stream's arc via window.__playinfo__
        // (set from playurlSSRData), which already carries bvid + cid — read
        // that first so we skip a whole extra season round-trip. Without this
        // the resolve chain needs two serial network calls and regularly
        // blows the 10s outer timeout on exactly this page type.
        // Guard: the player can overwrite __playinfo__ when it switches
        // episodes, so only trust this arc when the payload's own ep id
        // matches the URL (else fall through to the season API).
        try {
          const pi = window.__playinfo__ || window.playinfo;
          const payload = pi && (pi.result || (pi.data && pi.data.result) || pi);
          const arc = payload && (payload.arc
            || (payload.result && payload.result.arc));
          const ssrEp = payload && (() => {
            const bi = payload.play_view_business_info || {};
            return (bi.episode_info && bi.episode_info.ep_id)
              || (payload.supplement && payload.supplement.ogv_episode_info && payload.supplement.ogv_episode_info.episode_id)
              || null;
          })();
          if (arc && arc.bvid && arc.cid && (!ssrEp || String(ssrEp) === String(eid))) {
            console.log('[BiliDown] bvid/cid from SSR playinfo:', arc.bvid, arc.cid);
            return { bvid: arc.bvid, cid: String(arc.cid), epId: eid };
          }
        } catch (_) {}
        try {
          if (window.__INITIAL_STATE__) {
            const s = window.__INITIAL_STATE__;
            if (s.epInfo?.id == eid && s.epInfo.bvid) return { bvid: s.epInfo.bvid, cid: s.epInfo.cid, epId: eid };
            const f = (s.epList || []).find(e => e.id == eid);
            if (f?.bvid) return { bvid: f.bvid, cid: f.cid, epId: eid };
          }
        } catch (_) {}
        try {
          const r = await fetchWithTimeout(`https://api.bilibili.com/pgc/view/web/season?ep_id=${eid}`);
          const j = await r.json();
          const eps = (j?.result || {}).episodes || [];
          let t = eps.find(e => e.id == eid);
          if (!t && j?.result?.sections) for (const s of j.result.sections) { t = s.episodes?.find(e => e.id == eid); if (t) break; }
          if (t?.bvid) return { bvid: t.bvid, cid: t.cid, epId: eid };
        } catch (_) {}
      }

      // 付费课程/cheese —— 页面状态在 __EduPlayPiniaState__（Pinia），
      // 不是 __INITIAL_STATE__；且该状态里没有 bvid，只有 aid + cid + id。
      const cheese = location.pathname.match(/\/cheese\/play\/ep(\d+)/i);
      if (cheese) {
        const eid = cheese[1];
        try {
          const cz = getCheeseState();
          if (cz) {
            const ce = cz.currentEp && String(cz.currentEp.id) === String(eid)
              ? cz.currentEp
              : (cz.epList || []).find(e => String(e.id) === String(eid)) || cz.currentEp;
            if (ce && ce.cid) {
              return { bvid: undefined, aid: ce.aid, cid: String(ce.cid), epId: eid, isCheese: true };
            }
          }
        } catch (_) {}
        try {
          const st = window.__INITIAL_STATE__ || {};
          if (st.epInfo?.bvid) return { bvid: st.epInfo.bvid, cid: st.epInfo.cid, epId: eid, isCheese: true };
          if (st.videoData?.bvid) return { bvid: st.videoData.bvid, cid: st.videoData.cid, epId: eid, isCheese: true };
        } catch (_) {}
      }

      const ss = location.pathname.match(/\/bangumi\/play\/ss(\d+)/i);
      if (ss) {
        const sid = ss[1];
        // /ss pages are server-rendered too: the episode actually playing is
        // in the SSR playinfo payload, not in __INITIAL_STATE__ (absent).
        // Without this the fallback below returns episodes[0] — the FIRST
        // episode — no matter which episode the season page is playing.
        try {
          const pi = window.__playinfo__ || window.playinfo;
          const payload = pi && (pi.result || (pi.data && pi.data.result) || pi);
          const arc = payload && (payload.arc || (payload.result && payload.result.arc));
          const bi = (payload && payload.play_view_business_info) || {};
          const curEp = (bi.episode_info && bi.episode_info.ep_id)
            || (payload && payload.supplement && payload.supplement.ogv_episode_info && payload.supplement.ogv_episode_info.episode_id)
            || null;
          if (arc && arc.bvid && arc.cid) {
            console.log('[BiliDown] /ss SSR arc:', arc.bvid, arc.cid, 'ep:', curEp);
            return { bvid: arc.bvid, cid: String(arc.cid), epId: curEp || undefined };
          }
        } catch (_) {}
        try {
          if (window.__INITIAL_STATE__) {
            const s = window.__INITIAL_STATE__;
            if (s.epInfo?.bvid) return { bvid: s.epInfo.bvid, cid: s.epInfo.cid, epId: s.epInfo.id };
            if (s.epList?.length > 0) return { bvid: s.epList[0].bvid, cid: s.epList[0].cid, epId: s.epList[0].id };
          }
        } catch (_) {}
        try {
          const r = await fetchWithTimeout(`https://api.bilibili.com/pgc/view/web/season?season_id=${sid}`);
          const j = await r.json();
          const eps = (j?.result || {}).episodes || [];
          if (eps[0]) return { bvid: eps[0].bvid, cid: eps[0].cid, epId: eps[0].id };
        } catch (_) {}
      }

      try {
        const s = window.__INITIAL_STATE__ || {};
        if (s.bvid) return { bvid: s.bvid, cid: s.cid };
        if (s.epInfo?.bvid) return { bvid: s.epInfo.bvid, cid: s.epInfo.cid, epId: s.epInfo.id };
        if (s.videoData?.bvid) return { bvid: s.videoData.bvid, cid: s.videoData.cid };
      } catch (_) {}
      return null;
    };

    // 记录解析失败的具体原因,让"未找到视频流信息"从黑盒变成可诊断的提示
    let _lastResolveFailReason = null;
    // 从 playurl 响应里提取 dash;同时识别 412 风控 / durl(非 DASH)等特殊情况
    const extractDash = (pj) => {
      _lastResolveFailReason = null;
      if (!pj) return null;
      if (pj.code === 412 || Number(pj.code) === 412 || pj?.data?.code === 412 || pj?.result?.code === 412) {
        _lastResolveFailReason = 'risk';
        return null;
      }
      const d = pj?.data?.dash || pj?.result?.dash;
      if (d) return d;
      // Non-DASH responses come in two shapes:
      //   data.durl  : [ { url, backup_url } ]                      (legacy)
      //   data.durls : [ { quality, durl: [ { url, backup_url } ] } ] (current)
      // The pgc endpoint returns the second one when an episode has no
      // DASH stream (e.g. a locked/authorised-elsewhere episode answers
      // is_preview:1 with an MP4 "preview" playlist). Store whichever is
      // present — the caller normalises it.
      const direct = pj?.data?.durl || pj?.result?.durl
        || pj?.data?.durls || pj?.result?.durls;
      if (direct) {
        _lastResolveFailReason = 'durl:' + JSON.stringify(direct);
        return null;
      }
      return null;
    };

    async function resolveBilibili(specificCid, specificEpId) {
      // 番剧页以地址栏的 ep 为唯一依据。页面上 __playinfo_state__ /
      // __playinfo__ 会随播放器切集和自动连播变化，拿它当"当前集"会下错集
      // （用户先在正片页点点，再打开预告链接，读到的是正片 cid）。
      const isBangumiPage = /\/bangumi\/play\/(ep|ss)\d+/i.test(location.pathname);
      // 如果用户明确指定了 cid（分P选择器），优先使用，跳过自动检测
      const currentCid = (specificCid || isBangumiPage) ? null : getCurrentVideoCid();
      if (currentCid) {
        console.log('[BiliDown] Found current cid from:', currentCid.source, currentCid.cid);
        // 如果播放器有实时 cid，优先使用它来获取 dash
        const m = location.pathname.match(/\/video\/(BV[\w]+)/i);
        if (m) {
          const bvid = m[1];
          try {
            const pr = await fetchWithTimeout(`https://api.bilibili.com/x/player/playurl?cid=${currentCid.cid}&bvid=${bvid}&qn=120&fnval=4048&fourk=1`, { credentials: "include" });
            const pj = await pr.json();
            const d = extractDash(pj);
            if (d) {
              console.log('[BiliDown] Using real-time cid:', currentCid.cid);
              return d;
            }
          } catch (_) {}
        }

        // 番剧使用 ep_id 方式（优先使用选择器指定的 epId，否则用当前 URL 的）
        // ⚠️ 番剧页以 URL 的 epId 为准，cid 只当提示：页面上切换集次时
        // __playinfo__ 里的 cid 可能滞后于地址栏，拿它去拼请求会下错集。
        // pgc 接口本来就以 ep_id 定位资源，cid 不匹配也不影响返回结果。
        const ep = location.pathname.match(/\/bangumi\/play\/ep(\d+)/i);
        const epId = specificEpId || (ep ? ep[1] : null);
        if (epId) {
          try {
            const u = `https://api.bilibili.com/pgc/player/web/playurl?qn=120&fnval=4048&fourk=1&cid=${currentCid.cid}&ep_id=${epId}`;
            const pr = await fetchWithTimeout(u, { credentials: "include" });
            const pj = await pr.json();
            const d = extractDash(pj);
            if (d) {
              console.log('[BiliDown] Using real-time cid for bangumi:', currentCid.cid, 'epId:', epId);
              return d;
            }
          } catch (_) {}
        }
      }

      // 回退：尝试从页面嵌入的 __playinfo__ 获取 dash。
      // ⚠️ 番剧/影视页不能走这条路：播放器随时会把 window.__playinfo__ 换成
      // 当前正在播的集（用户先看了正片再点下载预告，就拿到正片的 dash → 下载
      // 出来的内容不对）。而且 SSR 页面上这块数据里 cid 在 result.arc 下、
      // 根本没有 dash，任何“校验 cid 是否匹配”的补丁都堵不住播放器的覆盖。
      // 番剧一律走下面的 API 解析（getBvid 已能直接读到 SSR 的 arc）。
      if (!specificCid && !isBangumiPage) {
        const p = window.__playinfo__ || window.playinfo;
        if (p?.dash) return p.dash;

        try {
          const m = document.body.innerHTML.match(/window\.__playinfo__\s*=\s*({.*?})(?:;|\n)/);
          if (m) { const d = JSON.parse(m[1]); if (d.dash || d.data?.dash) return d.dash || d.data.dash; }
        } catch (_) {}
      }

      // 最后回退：使用 getBvid 获取 bvid/cid 然后请求 API
      const info = await getBvid();
      if (!info) return null;
      const bvid = info.bvid;
      // 选择器指定的 epId 优先级高于页面初始数据
      const epId = specificEpId || info.epId;
      let cid = specificCid || info.cid;

      if (!cid && bvid) {
        const vr = await fetchWithTimeout(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, { credentials: "include" });
        const vj = await vr.json();
        const vd = vj?.data || {};
        if (!specificCid && vd.pages?.length > 0) {
          const pi = parseInt(new URLSearchParams(location.search).get('p') || '1', 10) - 1;
          cid = vd.pages[pi]?.cid || vd.cid || vd.pages[0]?.cid || 0;
        } else cid = vd.cid || vd.pages?.[0]?.cid || 0;
      }
      if (!cid && !epId) return null;

      let dash = null;
      if (bvid && cid) {
        try {
          const pr = await fetchWithTimeout(`https://api.bilibili.com/x/player/playurl?cid=${cid}&bvid=${bvid}&qn=120&fnval=4048&fourk=1`, { credentials: "include" });
          const pj = await pr.json();
          dash = extractDash(pj);
        } catch (_) {}
      }
      if (!dash && (epId || (bvid && cid))) {
        let u = `https://api.bilibili.com/pgc/player/web/playurl?qn=120&fnval=4048&fourk=1`;
        if (epId) u += `&ep_id=${epId}`; else u += `&cid=${cid}&bvid=${bvid}`;
        try { const pr = await fetchWithTimeout(u, { credentials: "include" }); const pj = await pr.json(); dash = extractDash(pj); } catch (_) {}
      }
      // cheese 课程专用 API（pugv，需 ep_id；旧的 p/player/playurl 已 404）
      if (!dash && info?.isCheese && (epId || cid)) {
        try {
          const u = `https://api.bilibili.com/pugv/player/web/playurl?qn=120&fnval=4048&fourk=1`
            + (epId ? `&ep_id=${epId}` : '')
            + (cid ? `&cid=${cid}` : '');
          const pr = await fetchWithTimeout(u, { credentials: "include" });
          const pj = await pr.json();
          dash = extractDash(pj);
        } catch (_) {}
      }
      return dash;
    }

    // ============================================================
    // 5. Track Selection
    // ============================================================
    const getAllUrls = t => {
      if (!t) return [];
      const o = [];
      const p = u => { if (u && !o.includes(u)) o.push(u); };
      p(t.baseUrl || t.base_url || t.url);
      if (Array.isArray(t.backupUrl || t.backup_url)) for (const u of t.backupUrl || t.backup_url) p(u);
      return o;
    };

    const isHdr = x => {
      if (!x) return false;
      const id = Number(x.id || x.codecid || x.codecId || 0);
      if (id === 125 || id === 126 || id === 127) return true;
      const cs = String(x.color_space || x.colorSpace || "");
      if (/2020|bt2020/i.test(cs)) return true;
      if (/709|bt709/i.test(cs)) return false;
      const tc = x.transfer_characteristics ?? x.transferCharacteristics ?? x.trc ?? x.transfer ?? x.hdr_type ?? x.hdrType ?? 0;
      if (Number(tc) === 16 || Number(tc) === 18) return true;
      const sig = JSON.stringify({
        codecs: x.codecs, mimeType: x.mimeType, frameRate: x.frame_rate || x.frameRate,
        hdr: x.hdr || x.hdr_type || x.hdrType,
        dovi: x.dovi || x.dolby_vision || x.dolbyVision,
        color: cs || x.color_primaries || x.colorPrimaries || x.matrix_coefficients || x.matrixCoefficients
      });
      return /dolby|vision|dovi|dvhe|dvh1|hdr|hlg|pq|smpte2084|arib-std-b67|bt2020/i.test(sig);
    };

    const pickBestVideo = (arr, wantHdr) => {
      if (!arr?.length) return null;
      const nonDrm = arr.filter(x => { const v = x && (x.drm_tech_type ?? x.drmTechType ?? x.is_drm ?? x.isDrm); return !(Number(v) > 0 || v === true); });
      const pool = nonDrm.length ? nonDrm : arr;
      const sdr = pool.filter(x => !isHdr(x)), hdr = pool.filter(x => isHdr(x));
      // Use HDR/SDR pools if isHdr can distinguish; otherwise fall back to SDR pool then full pool
      let target = (hdr.length > 0 && sdr.length > 0) ? (wantHdr ? hdr : sdr) : (sdr.length ? sdr : pool);
      console.log('[pickVideo] wantHdr:', wantHdr, '| SDR:', sdr.length, '| HDR:', hdr.length, '| target:', target.length);
      const isHevc = x => x.codecid === 12 || /hev1|hvc1/i.test(String(x.codecs || ""));
      const isAvc = x => x.codecid === 7 || /avc1/i.test(String(x.codecs || ""));
      const isAv1 = x => x.codecid === 13 || /av01/i.test(String(x.codecs || ""));
      for (const arr of [target.filter(isHevc), target.filter(isAvc), target.filter(isAv1)]) {
        if (arr.length) {
          arr.sort((a,b) => (b.bandwidth||0)-(a.bandwidth||0));
          const chosen = arr[0];
          console.log('[pickVideo] Selected:', chosen.codecs, 'bw=', chosen.bandwidth);
          return chosen.baseUrl || chosen.base_url || chosen.url;
        }
      }
      target.sort((a,b) => (b.bandwidth||0)-(a.bandwidth||0));
      return target[0]?.baseUrl || target[0]?.base_url || target[0]?.url;
    };

    const pickBestAudio = arr => {
      if (!arr?.length) return { url: null, track: null, urls: [] };
      let best = null, urls = [];
      for (const t of arr) {
        const id = Number(t?.id)||0, bw = Number(t?.bandwidth)||0;
        const u0 = t && (t.baseUrl || t.base_url || t.url);
        if (!best || id > best.id || (id === best.id && bw > best.bw)) best = { id, bw, track: t, url: u0 };
        for (const u of getAllUrls(t)) if (u && !urls.includes(u)) urls.push(u);
      }
      return { url: best?.url, track: best?.track, urls };
    };

    const safeName = n => {
      if (!n) return "bilibili_video";
      let s = String(n);
      try { s = s.normalize('NFKC'); } catch (_) {}
      s = s.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/[\u0000-\u001F\u007F]/g, "").replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");
      return s || "bilibili_video";
    };

    // ============================================================
    // 6. Streaming Download (single file handle, progress tracking)
    // ============================================================
    const streamDownload = async ({ url, filename, onProgress }) => {
      if (!window.showSaveFilePicker) throw new Error(T.noStreamSave);
      const handle = await window.showSaveFilePicker({ suggestedName: filename });
      let writable;
      try { writable = await handle.createWritable({ keepExistingData: false }); }
      catch (_) { writable = await handle.createWritable(); }

      let res;
      try {
        res = await fetch(url, { credentials: "include", referrer: location.href, referrerPolicy: "strict-origin-when-cross-origin", signal });
        if (res?.status === 403) res = await fetch(url, { credentials: "omit", referrer: "https://www.bilibili.com/", referrerPolicy: "strict-origin-when-cross-origin", signal });
        if (!res?.ok || !res?.body) throw new Error("fetch_failed");
      } catch {
        res = await fetch(url, { credentials: "omit", referrer: "https://www.bilibili.com/", referrerPolicy: "strict-origin-when-cross-origin", signal });
      }

      const total = Number(res.headers.get("content-length")) || 0;
      const reader = res.body.getReader();
      let loaded = 0, lastUpdate = 0;
      const start = performance.now();

      while (true) {
        if (signal.aborted) { try { await writable.abort(); } catch (_) {} throw new Error("Aborted"); }
        const { done, value } = await raceRead(reader);
        if (done) break;
        await writable.write(value);
        loaded += value.length;
        const now = performance.now();
        if (now - lastUpdate > 200) {
          lastUpdate = now;
          const elapsed = (now - start) / 1000;
          const speed = loaded / Math.max(0.1, elapsed);
          const pct = total ? (loaded / total) * 100 : 0;
          if (onProgress) onProgress({ loaded, total, speed, pct });
        }
      }
      await writable.close();
      return { loaded, total };
    };

    // ============================================================
    // 7. Streaming Merge (FFmpeg-free, sequential streams)
    // ============================================================
    const streamMerge = async ({ vUrl, aUrl, filename, vAllUrls, aAllUrls, existingHandle = null }) => {
      if (!window.showSaveFilePicker) {
        // Fallback: blob URL download for both (no file handle available)
        overlay.setStep(T.browserDl); overlay.setProgress(90);
        doSplitDownload(null, null, vAllUrls, aAllUrls, `${T.video}-${filename}.mp4`, `${T.audio}-${filename}.m4a`, null);
        return;
      }

      // IMPORTANT: Request file handle EARLY while user gesture is still active
      // showSaveFilePicker must be called in response to a user gesture
      let fileHandle = existingHandle;
      if (!fileHandle) {
        try {
          fileHandle = await window.showSaveFilePicker({
            suggestedName: `${T.video}-${filename}.mp4`,
            types: [{ description: 'MP4', accept: {'video/mp4': ['.mp4']} }]
          });
        } catch (e) {
          if (e.name === 'AbortError') { overlay.remove(); return; }
          // SecurityError: user activation (the popup click) expired while we were
          // resolving video info (slow network). Instead of silently falling back to
          // blob download in the default dir, surface a retry button — clicking it
          // grants a FRESH user gesture so the save picker can open again.
          if (e.name === 'SecurityError' || /user gesture|activation/i.test(String(e?.message || ''))) {
            overlay.setStep(T.errTitle);
            overlay.setDetail(T.securityRetryDetail);
            overlay.setProgress(0);
            overlay.addBtn(T.selectSaveRetry, async () => {
              try {
                const fh = await window.showSaveFilePicker({
                  suggestedName: `${T.video}-${filename}.mp4`,
                  types: [{ description: 'MP4', accept: {'video/mp4': ['.mp4']} }]
                });
                overlay.resetCancel();
                await streamMerge({ vUrl, aUrl, filename, vAllUrls, aAllUrls, existingHandle: fh });
              } catch (e2) {
                if (e2?.name === 'AbortError') { overlay.remove(); return; }
                console.warn('[BiliDown] Retry picker failed, blob fallback:', e2);
                overlay.setStep(T.browserDl); overlay.setProgress(90);
                doSplitDownload(null, null, vAllUrls, aAllUrls, `${T.video}-${filename}.mp4`, `${T.audio}-${filename}.m4a`, null);
              }
            });
            return;
          }
          throw e;
        }
      }

      overlay.setStep(T.coreLoad);
      overlay.setDetail("正在评估文件大小...");

      // ============================================================
      // Quick HEAD probe to estimate file sizes BEFORE downloading
      // This ensures fast decision: merge or split, with NO wasted download time
      // ============================================================
      const probeSize = async (url) => {
        // Try HEAD first (fastest)
        try {
          const r = await fetch(url, { method: 'HEAD', credentials: 'include',
            referrer: location.href, referrerPolicy: 'strict-origin-when-cross-origin', signal });
          if (r.ok) { const cl = Number(r.headers.get('content-length')); if (cl) return cl; }
        } catch (e) { /* fall through */ }
        // Fallback: GET with Range: bytes=0-0 to get Content-Range header
        try {
          const r = await fetch(url, { headers: { 'Range': 'bytes=0-0' }, credentials: 'include',
            referrer: location.href, referrerPolicy: 'strict-origin-when-cross-origin', signal });
          if (r.ok || r.status === 206) {
            const cr = r.headers.get('content-range');
            if (cr) { const m = cr.match(/\/(\d+)/); if (m) return Number(m[1]); }
            const cl = Number(r.headers.get('content-length')); if (cl) return cl;
          }
        } catch (e) { /* fall through */ }
        // Fallback 2: try without credentials
        try {
          const r = await fetch(url, { method: 'HEAD', credentials: 'omit',
            referrer: 'https://www.bilibili.com/', referrerPolicy: 'strict-origin-when-cross-origin', signal });
          if (r.ok) { const cl = Number(r.headers.get('content-length')); if (cl) return cl; }
        } catch (e) { /* fall through */ }
        return 0; // Unknown size
      };

      // Dynamic merge threshold: conservative formula to ensure "yes = success"
      // Chrome WASM heap is ~4GB max; FFmpeg needs ~2.5x file size
      // 4GB RAM → 500MB, 8GB → 800MB, 16GB → 1.2GB, 32GB+ → 1.8GB
      const getMergeThreshold = () => {
        const memGB = navigator.deviceMemory;
        if (!memGB) { console.log("[SizeCheck] deviceMemory N/A, default 600MB"); return 600 * 1024 * 1024; }
        let mb;
        if (memGB >= 32) mb = 1800;
        else if (memGB >= 16) mb = 1200;
        else if (memGB >= 8) mb = 800;
        else mb = 500;
        console.log("[SizeCheck] deviceMemory:", memGB, "GB → threshold:", mb, "MB");
        return mb * 1024 * 1024;
      };
      const MAX_SIZE_FOR_MERGE = getMergeThreshold();

      // Probe video + audio sizes (fast HEAD requests, ~0.5s total)
      const [estVideoSize, estAudioSize] = await Promise.all([
        probeSize(vUrl).catch(() => 0),
        probeSize(aUrl).catch(() => 0)
      ]);
      const estTotalSize = estVideoSize + estAudioSize;
      console.log("[SizeCheck] Estimated: video", Math.round(estVideoSize/1024/1024), "MB | audio", Math.round(estAudioSize/1024/1024), "MB | total", Math.round(estTotalSize/1024/1024), "MB | threshold", Math.round(MAX_SIZE_FOR_MERGE/1024/1024), "MB");

      // Pre-download decision: if we can estimate and it's too large, split NOW (no wasted download)
      if (estTotalSize > 0 && estTotalSize > MAX_SIZE_FOR_MERGE) {
        console.log("[SizeCheck] Estimated total exceeds threshold → offering split download immediately");
        await offerSplitDownload({
          size: estTotalSize, vUrls: vAllUrls, aUrls: aAllUrls,
          vName: `${T.video}-${filename}.mp4`, aName: `${T.audio}-${filename}.m4a`, fh: fileHandle
        });
        return;
      }

      // Request FFmpeg files from service worker via bridge (MAIN world cannot call chrome.runtime directly)
      const requestFFmpegFromSW = () => new Promise((resolve, reject) => {
        console.log("[FFmpeg] Requesting FFmpeg from service worker via bridge...");
        const requestId = 'ffmpeg_' + Date.now();
        const timeout = setTimeout(() => {
          window.removeEventListener('BILI_FFMPEG_RESPONSE', handler);
          reject(new Error("FFmpeg request timeout"));
        }, 25000);
        const handler = (e) => {
          if (e.detail?.requestId !== requestId) return;
          clearTimeout(timeout);
          window.removeEventListener('BILI_FFMPEG_RESPONSE', handler);
          if (e.detail?.success) {
            console.log("[FFmpeg] SW returned", e.detail.files.length, "files:", e.detail.files.map(f => f.path + "(" + f.size + "B)").join(", "));
            resolve({ files: e.detail.files, extId: e.detail.extId });
          } else {
            reject(new Error("SW error: " + (e.detail?.error || "unknown")));
          }
        };
        window.addEventListener('BILI_FFMPEG_RESPONSE', handler);
        window.dispatchEvent(new CustomEvent("BILI_TRIGGER_FFMPEG", { detail: { requestId } }));
      });

      // Load FFmpeg - request from service worker (the reliable path)
      const loadFFmpeg = async () => {
        console.log("[FFmpeg] Starting loadFFmpeg via service worker...");
        console.log("[FFmpeg] SharedArrayBuffer:", !!window.SharedArrayBuffer);

        // Load ffmpeg.min.js first via script tag with timeout
        const ffmpegUrl = window.__FFMPEG_URL__;
        if (ffmpegUrl && !window.FFmpeg) {
          console.log("[FFmpeg] Loading ffmpeg.min.js via script tag:", ffmpegUrl);
          await Promise.race([
            new Promise((res, rej) => {
              const s = document.createElement("script");
              s.src = ffmpegUrl;
              s.onload = () => { console.log("[FFmpeg] ffmpeg.min.js loaded OK"); res(); };
              s.onerror = (e) => { console.error("[FFmpeg] ffmpeg.min.js load error:", e); rej(new Error("ffmpeg.min.js failed")); };
              (document.head || document.documentElement).appendChild(s);
            }),
            new Promise((_, rej) => setTimeout(() => rej(new Error("ffmpeg.min.js load timeout")), 15000))
          ]);
        }
        if (!window.FFmpeg?.createFFmpeg) throw new Error("FFmpeg library not loaded");

        // Request core files from service worker to get extension ID
        const { files, extId } = await Promise.race([
          requestFFmpegFromSW(),
          new Promise((_, rej) => setTimeout(() => rej(new Error("SW request timeout")), 20000))
        ]);
        if (!files?.length || !extId) throw new Error("No FFmpeg files or extension ID from SW");

        // Determine MT vs ST.
        // ST lives in ffmpeg/st/ under canonical file names: ffmpeg.min.js
        // derives the wasm and worker URLs by replacing the literal
        // "ffmpeg-core.js" inside the core path, so a "-st" suffix breaks
        // both substitutions.
        const useMT = !!window.SharedArrayBuffer;
        const corePath = useMT ? 'ffmpeg/ffmpeg-core.js' : 'ffmpeg/st/ffmpeg-core.js';
        const wasmPath = useMT ? 'ffmpeg/ffmpeg-core.wasm' : 'ffmpeg/st/ffmpeg-core.wasm';

        console.log("[FFmpeg] Using", useMT ? "MT" : "ST", "core:", corePath, "wasm:", wasmPath, "extId:", extId);

        // Build extension URLs for direct loading (files are web_accessible_resources)
        const coreJsUrl = `chrome-extension://${extId}/${corePath}`;
        const wasmUrl = `chrome-extension://${extId}/${wasmPath}`;
        console.log("[FFmpeg] Core JS URL:", coreJsUrl);
        console.log("[FFmpeg] WASM URL:", wasmUrl);

        // Let ffmpeg.wasm handle loading — it will fetch core JS + WASM from our URLs
        // Do NOT pre-load ffmpeg-core.js as a script tag (was causing WASM to load from unpkg default)
        const createFFmpeg = window.FFmpeg.createFFmpeg;

        // Create FFmpeg with corePath/wasmPath pointing to extension URLs.
        // ffmpeg.min.js instantiates the core with cwrap(opts.mainName ||
        // "proxy_main"). The multi-threaded core exports proxy_main; the
        // single-threaded core exports _main and has no proxy_main at all —
        // without mainName, cwrap throws "Cannot call unknown function
        // proxy_main" and load() never resolves.
        const ffmpeg = createFFmpeg({
          corePath: coreJsUrl,
          wasmPath: wasmUrl,
          ...(useMT ? {} : { mainName: "main" }),
          log: true
        });
        console.log("[FFmpeg] Calling ffmpeg.load()...");
        try {
          await Promise.race([
            ffmpeg.load(),
            new Promise((_, rej) => setTimeout(() => rej(new Error("ffmpeg.load() timeout")), 30000))
          ]);
          console.log("[FFmpeg] FFmpeg loaded successfully!");
          return ffmpeg;
        } catch (e) {
          console.error("[FFmpeg] ffmpeg.load() failed:", e);
          throw e;
        }
      };

      // Fetch into memory with backup URL support
      const fetchBin = async (urls, label) => {
        if (!Array.isArray(urls)) urls = [urls];
        overlay.setStep(`${T.dlStep}${label}...`);
        console.log(`[FetchBin] ${label} URLs to try:`, urls);
        
        let lastError = null;
        for (let i = 0; i < urls.length; i++) {
          const url = urls[i];
          try {
            console.log(`[FetchBin] Trying ${label} URL ${i + 1}/${urls.length}`);
            let res;
            try {
              // First try with credentials (same as streamDownload)
              res = await fetch(url, { credentials: "include", referrer: location.href, referrerPolicy: "strict-origin-when-cross-origin", signal });
              if (res?.status === 403 || !res?.ok) {
                // If 403 or failed, try without credentials
                console.log(`[FetchBin] First attempt failed, trying without credentials`);
                res = await fetch(url, { credentials: "omit", referrer: "https://www.bilibili.com/", referrerPolicy: "strict-origin-when-cross-origin", signal });
              }
            } catch (e) {
              console.warn(`[FetchBin] First fetch attempt failed:`, e);
              // Fallback to without credentials
              res = await fetch(url, { credentials: "omit", referrer: "https://www.bilibili.com/", referrerPolicy: "strict-origin-when-cross-origin", signal });
            }
            
            if (!res?.ok || !res?.body) throw new Error(`${label} fetch failed, status: ${res?.status}`);

            const bouncedTo = redirectedSomewhereUnknown(res, url);
            if (bouncedTo) {
              // Referer is dropped across the redirect, so this mirror will
              // 403. Move on to the next one rather than fail the track.
              console.warn(`[FetchBin] ${label} mirror redirected to uncached host, skipping:`, bouncedTo.split('/')[2]);
              lastError = new Error(`redirected to ${bouncedTo}`);
              continue;
            }

            const total = Number(res.headers.get("content-length")) || 0;
            console.warn(`[FetchBin] ${label} Content-Length:`, Math.round(total/1024/1024), "MB | Threshold:", Math.round(MAX_SIZE_FOR_MERGE/1024/1024), "MB");
            // Early abort: if a single track already exceeds merge threshold, don't waste time downloading
            if (total > 0 && total > MAX_SIZE_FOR_MERGE) {
              console.warn(`[FetchBin] ${label} alone (${Math.round(total/1024/1024)}MB) exceeds threshold → aborting download`);
              throw new Error(`FILE_TOO_LARGE:${label}:${total}`);
            }
            const reader = res.body.getReader();
            const chunks = []; let loaded = 0;
            const start = performance.now(); let lastUpd = 0;
            while (true) {
              if (signal.aborted) throw new Error("Aborted");
              const { done, value } = await raceRead(reader);
              if (done) break;
              chunks.push(value); loaded += value.length;
              // Memory guard: chunked transfer (no Content-Length) can silently
              // exceed the merge threshold while accumulating in RAM → OOM.
              // Abort as soon as we cross it and let the caller split instead.
              if (!total && loaded > MAX_SIZE_FOR_MERGE) {
                console.warn(`[FetchBin] ${label} loaded ${Math.round(loaded/1024/1024)}MB without Content-Length, exceeds threshold → aborting`);
                throw new Error(`FILE_TOO_LARGE:${label}:${loaded}`);
              }
              const now = performance.now();
              if (now - lastUpd > 200) {
                lastUpd = now;
                const elapsed = (now - start) / 1000;
                const pct = total ? (loaded / total) * 100 : 0;
                overlay.setDetail(`${label}: ${fmtBytes(loaded)} / ${fmtBytes(total)} (${fmtBytes(loaded/Math.max(0.1,elapsed))}/s) ${pct.toFixed(0)}%`);
              }
            }
            const buf = new Uint8Array(loaded);
            let off = 0; for (const c of chunks) { buf.set(c, off); off += c.length; }
            console.log(`[FetchBin] ${label} download OK, size: ${buf.byteLength} bytes`);
            return buf;
          } catch (e) {
            lastError = e;
            console.error(`[FetchBin] ${label} URL ${i + 1} failed:`, e);
            if (signal.aborted) throw e;
          }
        }
        console.error(`[FetchBin] All ${label} URLs failed`);
        throw lastError || new Error(`${label} fetch failed`);
      };

      // First try to merge in memory
      let vBin, aBin;
      try {
        overlay.setStep(`${T.dlStep}${T.video}...`);
        overlay.setProgress(5);
        vBin = await fetchBin(vAllUrls, T.video);

        overlay.setProgress(45);
        overlay.setStep(`${T.dlStep}${T.audio}...`);
        aBin = await fetchBin(aAllUrls, T.audio);
      } catch(e) {
        if (e?.message === "Aborted") throw e;
        // FILE_TOO_LARGE: Content-Length header already exceeds threshold → split immediately
        if (String(e?.message || '').startsWith('FILE_TOO_LARGE:')) {
          console.warn("[SizeCheck] fetchBin aborted early:", e.message);
          const abortSize = Number(String(e.message).split(':')[2]) || 0;
          await offerSplitDownload({
            size: abortSize, vUrls: vAllUrls, aUrls: aAllUrls,
            vName: `${T.video}-${filename}.mp4`, aName: `${T.audio}-${filename}.m4a`, fh: fileHandle
          });
          return;
        }
        console.error("[BiliDown] Fetch failed, falling back to separate download:", e);
        overlay.setStep(T.errTitle);
        overlay.setDetail(T.mergeFailDetail);
        await offerSplitDownload({
          size: 0, vUrls: vAllUrls, aUrls: aAllUrls,
          vName: `${T.video}-${filename}.mp4`, aName: `${T.audio}-${filename}.m4a`, fh: fileHandle,
          msg: T.mergeFailConfirm.replace("{msg}", e?.message || T.dlFail)
        });
        return;
      }

      // Safety net: always check actual downloaded size against threshold
      // HEAD probe may fail or return inaccurate values on some CDNs
      const actualTotalSize = vBin.byteLength + aBin.byteLength;
      if (actualTotalSize > MAX_SIZE_FOR_MERGE) {
        console.log("[SizeCheck] Actual size", Math.round(actualTotalSize/1024/1024), "MB exceeds threshold", Math.round(MAX_SIZE_FOR_MERGE/1024/1024), "MB → split");
        await offerSplitDownload({
          size: actualTotalSize, vData: vBin, aData: aBin,
          vName: `${T.video}-${filename}.mp4`, aName: `${T.audio}-${filename}.m4a`, fh: fileHandle
        });
        return;
      }

      overlay.setStep(T.merge);
      overlay.setProgress(85);

      try {
        const ffmpeg = await loadFFmpeg();
        ffmpeg.FS("writeFile", "v.m4s", vBin);
        ffmpeg.FS("writeFile", "a.m4s", aBin);
        await ffmpeg.run("-i", "v.m4s", "-i", "a.m4s", "-c", "copy", "out.mp4");
        const out = ffmpeg.FS("readFile", "out.mp4");
        ffmpeg.FS("unlink", "out.mp4"); ffmpeg.FS("unlink", "v.m4s"); ffmpeg.FS("unlink", "a.m4s");
        vBin = null; aBin = null;

        // Save via File System Access API (handle obtained early)
        overlay.setStep(T.saveFile);
        try {
          const w = await fileHandle.createWritable();
          await w.write(out);
          await w.close();
        } catch (e) {
          console.warn("[FFmpeg] File handle write failed, falling back to blob:", e);
          const mergedBin = out;
          overlay.setStep(T.browserDl); overlay.setProgress(90);
          overlay.setDetail("文件保存失败，尝试浏览器下载...");
          saveBlob(mergedBin, `${T.video}-${filename}.mp4`);
          overlay.setStep(T.dlDone); overlay.setProgress(100); overlay.done();
          setTimeout(() => overlay.remove(), 5000);
          return;
        }

        overlay.setStep(T.dlDone);
        overlay.setProgress(100);
        overlay.done();
        setTimeout(() => overlay.remove(), 5000);
        maybeInviteReview();
        return;
      } catch(e) {
        console.warn("[FFmpeg] Merge failed:", e);
        if (e?.name === 'AbortError' || e?.message === 'Aborted' || signal?.aborted) {
          overlay.setStep(T.canceled); setTimeout(() => overlay.remove(), 2000); return;
        }
        var ffmpegError = e;
      }

      // If merge failed, offer separate download via blob URL (data already in memory)
      overlay.setStep(T.errTitle);
      const isOOM = /Array buffer allocation|out of memory|Cannot allocate/i.test(String(ffmpegError?.message || ''));
      overlay.setDetail(isOOM ? T.oomDetail : T.mergeFailDetail);
      await offerSplitDownload({
        size: 0, vData: vBin, aData: aBin,
        vName: `${T.video}-${filename}.mp4`, aName: `${T.audio}-${filename}.m4a`, fh: fileHandle,
        msg: T.mergeFailConfirm.replace("{msg}", isOOM ? T.oomShort : T.mergeErrShort)
      });
    };

    // Ask the user (in-page button, so the click grants user activation) and, on
    // confirm, grab the audio handle and start the split download. Must be used
    // instead of window.confirm() — see acquireAudioHandle comment above.
    const offerSplitDownload = async ({ size, vData, aData, vUrls, aUrls, vName, aName, fh, msg = null }) => {
      // Only override the overlay's step line for the "file too large" case;
      // failure paths (merge error) set their own title/detail beforehand.
      if (!msg) { overlay.setStep(T.bigFile); overlay.setDetail(T.bigFileDetail); }
      const text = msg || T.bigFileConfirm.replace("{size}", fmtBytes(size));
      const ok = await overlay.ask(text, T.yes, T.no);
      if (!ok) { overlay.remove(); return; }
      try {
        const afh = await acquireAudioHandle(aName);
        doSplitDownload(vData, aData, vUrls, aUrls, vName, aName, fh, afh);
      } catch (e) {
        console.error('[Split] Split download crashed:', e);
        overlay.setStep(T.errTitle); overlay.setDetail(String(e?.message || e));
      }
    };

    // Download via blob URL — works for small files (<500MB), no user gesture needed
    const saveBlob = (data, suggestedName, callback) => {
      console.log('[SaveBlob] Creating:', suggestedName, Math.round(data.byteLength/1024/1024), 'MB');
      const blob = new Blob([data], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none'; a.href = url; a.download = suggestedName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (_) {} }, 120000);
      console.log('[SaveBlob] Triggered:', suggestedName);
      if (callback) callback();
    };

    // ============================================================
    // Review invitation (policy-compliant)
    // CWS/Edge policy forbids *incentivized* or *fraudulent* reviews, but
    // inviting a user to rate is allowed. Rules we follow:
    //   - only after 3 successful downloads, and only once ever
    //   - never ask for "5 stars"; never offer anything in return
    //   - dismissible, and dismissal is remembered permanently
    // State goes through the bridge (chrome.storage is unavailable in the
    // MAIN world).
    // ============================================================
    const RATING_DONE_KEY = 'bd_rating_prompt';
    const RATING_MIN_DOWNLOADS = 3;
    // Bilibili's own store links; keep them in sync with the README.
    const REVIEW_URLS = [
      'https://chromewebstore.google.com/detail/ofbbghlmmeflcpddebdhoobpfjgeehjo',
      'https://microsoftedge.microsoft.com/addons/detail/edlnheglpfhhabfognopdcpbliijllga',
    ];

    // Ask the ISOLATED-world bridge for the stored counter, increment it,
    // and decide whether to show the invitation. Fire-and-forget: a failure
    // here must never affect the download that just finished.
    const maybeInviteReview = () => {
      try {
        const requestId = 'rating_' + Date.now();
        const handler = (e) => {
          if (e.detail?.requestId !== requestId) return;
          window.removeEventListener('BILI_RATING_STATE', handler);
          const d = e.detail || {};
          if (d.shouldPrompt) showReviewToast(d.reviewUrl);
        };
        window.addEventListener('BILI_RATING_STATE', handler);
        window.dispatchEvent(new CustomEvent('BILI_RATING_CHECK', { detail: { requestId } }));
        // If the bridge never answers, drop the listener so it can't leak.
        setTimeout(() => window.removeEventListener('BILI_RATING_STATE', handler), 4000);
      } catch (_) {}
    };

    const showReviewToast = (reviewUrl) => {
      if (document.getElementById('bd-review-toast')) return;
      const lang = window.__BILI_LANG__ || 'zh';
      const t = lang === 'en'
        ? {
            title: 'Glad it worked!',
            body: 'If this extension helped, a quick store rating would mean a lot.',
            rate: 'Rate it',
            later: 'Not now',
          }
        : {
            title: '下载顺利！',
            body: '如果这个插件帮到了你，去商店给个评价会很有帮助。',
            rate: '去评价',
            later: '暂不',
          };

      const box = document.createElement('div');
      box.id = 'bd-review-toast';
      // Appears IMMEDIATELY — the user may close the tab the moment the download
      // finishes, so any delay means the invitation is simply never seen.
      // Instead of deferring, sit ABOVE the download overlay: after a fresh
      // download the overlay still occupies right/bottom 16px for ~5s.
      // Start below the fold and lift once the real height is known (see the
      // offsetHeight measurement after mount) — a fixed clearance breaks as
      // soon as the copy wraps to a different number of lines (en vs zh).
      // Same metrics as the download overlay so the two cards look like one
      // system: min 260 / max 360 wide, 16px padding, 8px radius, 14px/1.6.
      box.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;' +
        'background:rgba(0,0,0,0.85);color:#fff;border:1px solid rgba(255,255,255,0.12);' +
        'border-radius:8px;padding:16px;font:14px/1.6 system-ui,sans-serif;' +
        'box-shadow:0 4px 12px rgba(0,0,0,0.5);min-width:260px;max-width:360px;box-sizing:border-box;' +
        'transition:bottom .35s ease;';
      box.innerHTML = '<button class="bd-r-close" aria-label="close" style="position:absolute;top:8px;' +
        'right:10px;background:none;border:0;color:#888;font-size:16px;line-height:1;cursor:pointer;' +
        'padding:0;font-family:inherit;">×</button>' +
        '<div class="bd-r-title" style="font-weight:bold;color:#FB7299;margin-bottom:8px;padding-right:18px;' +
        'border-bottom:1px solid rgba(255,255,255,0.2);padding-bottom:4px;"></div>' +
        '<div class="bd-r-body" style="color:rgba(255,255,255,0.8);font-size:12px;margin-bottom:12px;"></div>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
        '<button class="bd-r-later" style="background:transparent;border:1px solid #555;color:#aaa;' +
        'padding:4px 12px;border-radius:6px;font-size:12px;cursor:pointer;font-family:inherit;"></button>' +
        '<button class="bd-r-go" style="background:#FB7299;border:0;color:#fff;padding:4px 14px;' +
        'border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit;"></button>' +
        '</div>';
      // Class-based, not index-based: adding the close button changed the
      // positional order and would put the body text into the title slot.
      box.querySelector('.bd-r-title').textContent = t.title;
      box.querySelector('.bd-r-body').textContent = t.body;
      const later = box.querySelector('.bd-r-later');
      const go = box.querySelector('.bd-r-go');
      later.textContent = t.later;
      go.textContent = t.rate;

      const dismiss = (rated) => {
        try { box.remove(); } catch (_) {}
        // Either way the invitation never appears again.
        window.dispatchEvent(new CustomEvent('BILI_RATING_DISMISS', { detail: { rated: !!rated } }));
      };
      box.querySelector('.bd-r-close').onclick = () => dismiss(false);
      later.onclick = () => dismiss(false);
      go.onclick = () => {
        try { window.open(reviewUrl || REVIEW_URLS[0], '_blank', 'noopener'); } catch (_) {}
        dismiss(true);
      };
      // Mount hidden so we can measure the real card height, then lift it above
      // the overlay by exactly that much. Fixes the en/zh height difference.
      box.style.visibility = 'hidden';
      document.body.appendChild(box);
      try {
        const overlayEl = document.getElementById('bili-download-overlay');
        if (overlayEl) {
          // Copy the overlay's real width. min-width/max-width alone leave the
          // card sized by its own content, so the two would differ by tens of
          // pixels when shown together.
          const ow = overlayEl.offsetWidth;
          if (ow > 0) {
            box.style.width = ow + 'px';
            box.style.minWidth = '0';
            box.style.maxWidth = 'none';
          }
          // overlay occupies bottom:16px plus its own height; clear it entirely.
          box.style.bottom = (16 + overlayEl.offsetHeight + 16) + 'px';
        }
      } catch (_) {}
      box.style.visibility = 'visible';
      // Once the download overlay has auto-removed itself (~5s), drop the card
      // back to the normal corner position so it doesn't float mid-screen.
      setTimeout(() => {
        try {
          if (!document.getElementById('bd-review-toast')) return;
          if (!document.getElementById('bili-download-overlay')) box.style.bottom = '16px';
        } catch (_) {}
      }, 5600);
      // Stays until the user acts: closing it is what records "seen", so an
      // auto-dismiss would silently consume the one-time invitation.
    };

    // Fetch URL(s) into blob with progress
    const fetchToBlob = async (urls, name) => {
      if (!Array.isArray(urls)) urls = [urls];
      for (const url of urls) {
        try {
          overlay.setDetail(`${name}: 下载中...`);
          const res = await fetch(url, { credentials: 'include', referrer: location.href, referrerPolicy: 'strict-origin-when-cross-origin', signal });
          if (!res.ok) continue;
          const total = Number(res.headers.get('content-length')) || 0;
          const reader = res.body.getReader();
          const chunks = []; let loaded = 0; const start = performance.now(); let lastUpd = 0;
          while (true) {
            const { done, value } = await raceRead(reader);
            if (done) break;
            chunks.push(value); loaded += value.length;
            const now = performance.now();
            if (now - lastUpd > 200) {
              lastUpd = now;
              const pct = total ? `${Math.round(loaded/total*100)}%` : '';
              overlay.setDetail(`${name}: ${fmtBytes(loaded)}/${fmtBytes(total)} ${pct}`);
            }
          }
          const buf = new Uint8Array(loaded);
          let off = 0; for (const c of chunks) { buf.set(c, off); off += c.length; }
          overlay.setDetail(`${name}: 保存中...`);
          saveBlob(buf, name);
          return;
        } catch (e) { console.warn('[FetchBlob] URL failed:', e); }
      }
    };

    // Shared progress state — video + audio combined into one overlay line
    const _prog = { v: '', a: '' };
    const _updateDetail = () => {
      let line = '';
      if (_prog.v) line += _prog.v;
      if (_prog.a) line += (line ? ' | ' : '') + _prog.a;
      overlay.setDetail(line || '下载中...');
    };

    // Stream with progress — pipes fetch body to file handle with overlay progress updates
    let _lastProgressUpdate = 0;
    const streamWithProgress = async (res, writable, label, totalSize) => {
      const reader = res.body.getReader();
      const start = performance.now();
      let loaded = 0;
      const chunks = [];
      while (true) {
        const { done, value } = await raceRead(reader);
        if (done) break;
        loaded += value.length;
        chunks.push(value);
        if (chunks.reduce((s, c) => s + c.length, 0) > 64 * 1024 * 1024) {
          const merged = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
          let off = 0; for (const c of chunks) { merged.set(c, off); off += c.length; }
          chunks.length = 0;
          await writable.write(merged);
        }
        const now = performance.now();
        if (now - _lastProgressUpdate > 200) {
          _lastProgressUpdate = now;
          const elapsed = Math.max(0.1, (now - start) / 1000);
          const pct = totalSize ? Math.round(loaded / totalSize * 100) : 0;
          _prog.v = `${label}: ${fmtBytes(loaded)}/${fmtBytes(totalSize)} (${fmtBytes(loaded/elapsed)}/s) ${pct}%`;
          _updateDetail();
        }
      }
      if (chunks.length > 0) {
        const merged = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
        let off = 0; for (const c of chunks) { merged.set(c, off); off += c.length; }
        await writable.write(merged);
      }
      await writable.close();
      _prog.v = `${label}: ✓ ${fmtBytes(loaded)}`;
      _updateDetail();
    };

    // Acquire an audio save handle so audio lands in the SAME FOLDER as the video.
    //
    // NOTE: there is no way to derive the video's folder from its file handle —
    // FileSystemFileHandle has NO getParent() (that method belongs to the old
    // FileSystemEntry API). So this must open a real picker, which requires
    // transient user activation. Callers MUST therefore ask for confirmation via
    // overlay.ask() (a real DOM button click grants activation) and NOT via
    // window.confirm() (its OK click does NOT), or the picker throws SecurityError.
    //
    // Returns null on any failure — caller falls back to blob download in the
    // browser default dir. NEVER let this kill the download.
    const acquireAudioHandle = async (aName) => {
      if (!window.showSaveFilePicker) return null;
      try {
        return await window.showSaveFilePicker({
          suggestedName: aName,
          types: [{ description: 'M4A', accept: {'audio/mp4': ['.m4a', '.m4s']} }]
        });
      } catch (e) {
        if (e?.name === 'AbortError') return null; // user cancelled audio dialog
        // SecurityError (expired user activation) or any other failure: fall back to
        // blob download rather than rethrowing into an unhandled rejection.
        console.warn('[Split] Audio handle acquisition failed, falling back to blob:', e?.name, e?.message);
        return null;
      }
    };

    // Unified split download — handles all scenarios
    // afh = optional audio file handle; when provided, audio is written there
    // (follows the video's chosen location) instead of the browser default dir.
    const doSplitDownload = (vData, aData, vUrls, aUrls, vName, aName, fh, afh = null) => {
      overlay.setStep(T.browserDl); overlay.setProgress(90);
      _prog.v = ''; _prog.a = '';
      let _done = 0, _failed = false;
      const _checkDone = (failed) => { if (failed) _failed = true; _done++; if (_done >= 2) { overlay.setProgress(100); if (_failed) { overlay.setStep(T.dlFailTitle); } overlay.done(); } };
      if (!fh) {
        console.warn('[Split] No fileHandle, using blob fallback');
        // Download video and audio via blob URLs (no file handle available)
        if (vData) { saveBlob(vData, vName || 'fallback.mp4'); _checkDone(); }
        else if (vUrls) fetchToBlob(vUrls, vName || 'fallback.mp4').then(_checkDone);
        if (aData) { saveBlob(aData, aName || 'fallback.m4a'); _checkDone(); }
        else if (aUrls) setTimeout(() => fetchToBlob(aUrls, aName || 'fallback.m4a').then(_checkDone), 500);
        return;
      }
      // Video — prefer fileHandle, stream to disk
      if (vData) {
        (async () => {
          try {
            _prog.v = `${T.video}: 写入中... ${fmtBytes(vData.byteLength)}`;
            _updateDetail();
            const w = await fh.createWritable();
            await w.write(vData);
            await w.close();
            _prog.v = `${T.video}: ✓`;
            _updateDetail(); _checkDone();
          } catch (e) { console.error('[Split] Video handle write FAILED:', e); saveBlob(vData, vName); _checkDone(); }
        })();
      } else {
        (async () => {
          const urls = Array.isArray(vUrls) ? vUrls : [vUrls];
          for (const url of urls) {
            try {
              if (signal.aborted) throw new Error("Aborted");
              let res;
              try {
                res = await fetch(url, { credentials: 'include', referrer: location.href, referrerPolicy: 'strict-origin-when-cross-origin', signal });
                if (res?.status === 403 || !res?.ok) {
                  res = await fetch(url, { credentials: 'omit', referrer: 'https://www.bilibili.com/', referrerPolicy: 'strict-origin-when-cross-origin', signal });
                }
              } catch (e) {
                res = await fetch(url, { credentials: 'omit', referrer: 'https://www.bilibili.com/', referrerPolicy: 'strict-origin-when-cross-origin', signal });
              }
              const total = Number(res.headers.get('content-length')) || 0;
              if (!res.ok || !res.body) continue;
              const w = await fh.createWritable();
              _prog.v = `${T.video}: 0/${fmtBytes(total)}`;
              _updateDetail();
              await streamWithProgress(res, w, T.video, total);
              _checkDone();
              return;
            } catch (e) {
              if (e?.message === 'Aborted' || signal.aborted) { overlay.remove(); return; }
              if (e?.message === 'READ_STALLED') { _prog.v = `${T.video}: ${T.stallDetect}`; _updateDetail(); }
              console.error('[Split] Video URL FAILED:', e.message || e);
            }
          }
          _prog.v = `${T.video}: 所有 URL 失败`;
          _updateDetail(); _checkDone(true);
        })();
      }
      // Audio — written to afh (chosen folder) when available, else blob default dir
      setTimeout(() => {
        const audioDone = () => { _prog.a = `${T.audio}: ✓`; _updateDetail(); _checkDone(); };
        // When the video went to a user-chosen folder but audio had no handle
        // (cancelled / gesture expired / write failed), say so explicitly —
        // otherwise the user finds the audio silently in the default dir.
        const blobAudioDone = () => {
          _prog.a = `${T.audio}: ✓${fh ? ` ${T.audioFallbackDefaultDir}` : ''}`;
          _updateDetail(); _checkDone();
        };
        const audioBlobFallback = () => {
          if (aData) { _prog.a = `${T.audio}: 保存中...`; _updateDetail(); saveBlob(aData, aName, blobAudioDone); }
          else {
            if (!Array.isArray(aUrls)) aUrls = [aUrls];
            _prog.a = `${T.audio}: 下载中...`;
            _updateDetail();
            (async () => {
              for (const url of aUrls) {
                try {
                  const res = await fetch(url, { credentials: 'include', referrer: location.href, referrerPolicy: 'strict-origin-when-cross-origin', signal });
                  if (!res.ok) continue;
                  const total = Number(res.headers.get('content-length')) || 0;
                  const reader = res.body.getReader();
                  const chunks = []; let loaded = 0; const start = performance.now(); let lastUpd = 0;
                  while (true) {
                    if (signal.aborted) throw new Error("Aborted");
                    const { done, value } = await raceRead(reader);
                    if (done) break;
                    chunks.push(value); loaded += value.length;
                    const now = performance.now();
                    if (now - lastUpd > 200) {
                      lastUpd = now;
                      const pct = total ? ` ${Math.round(loaded/total*100)}%` : '';
                      _prog.a = `${T.audio}: ${fmtBytes(loaded)}/${fmtBytes(total)}${pct}`;
                      _updateDetail();
                    }
                  }
                  const buf = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
                  let off = 0; for (const c of chunks) { buf.set(c, off); off += c.length; }
                  _prog.a = `${T.audio}: 触发下载...`;
                  _updateDetail();
                  saveBlob(buf, aName, blobAudioDone);
                  return;
                } catch (e) {
                  if (e?.message === 'Aborted' || signal.aborted) { overlay.remove(); return; }
                  console.warn('[Audio] URL failed:', e);
                }
              }
              blobAudioDone();
            })();
          }
        };
        // If we have an audio handle, write to it; else fall back to blob.
        if (afh) {
          // Stream one audio response into the audio file handle with progress.
          // Returns when done; throws on error so the caller can try the next URL.
          // On error the writable is aborted, which discards partial content
          // (the on-disk file reverts) instead of leaving a 0-byte corpse.
          const streamAudioToHandle = async (res) => {
            const total = Number(res.headers.get('content-length')) || 0;
            const w = await afh.createWritable();
            const reader = res.body.getReader();
            let loaded = 0; const start = performance.now(); let lastUpd = 0;
            try {
              while (true) {
                if (signal.aborted) throw new Error("Aborted");
                const { done, value } = await raceRead(reader);
                if (done) break;
                await w.write(value); loaded += value.length;
                const now = performance.now();
                if (now - lastUpd > 200) {
                  lastUpd = now;
                  const pct = total ? ` ${Math.round(loaded/total*100)}%` : '';
                  _prog.a = `${T.audio}: ${fmtBytes(loaded)}/${fmtBytes(total)}${pct}`;
                  _updateDetail();
                }
              }
              await w.close();
            } catch (err) {
              try { await w.abort(); } catch (_) {} // discard partial file
              throw err;
            }
            audioDone();
          };
          if (aData) {
            _prog.a = `${T.audio}: 写入中... ${fmtBytes(aData.byteLength)}`; _updateDetail();
            (async () => {
              try {
                const w = await afh.createWritable();
                await w.write(aData);
                await w.close();
                audioDone();
              } catch (e) { console.error('[Split] Audio handle write FAILED:', e); audioBlobFallback(); }
            })();
          } else {
            if (!Array.isArray(aUrls)) aUrls = [aUrls];
            _prog.a = `${T.audio}: 下载中...`; _updateDetail();
            (async () => {
              for (const url of aUrls) {
                try {
                  if (signal.aborted) throw new Error("Aborted");
                  // Fetch the response fully before creating the writable — a failed
                  // fetch must not leave a 0-byte file in the user's chosen folder.
                  const res = await fetch(url, { credentials: 'include', referrer: location.href, referrerPolicy: 'strict-origin-when-cross-origin', signal });
                  if (!res.ok || !res.body) {
                    // Retry without credentials (403 on some CDN nodes)
                    const res2 = await fetch(url, { credentials: 'omit', referrer: 'https://www.bilibili.com/', referrerPolicy: 'strict-origin-when-cross-origin', signal });
                    if (!res2.ok || !res2.body) continue;
                    return await streamAudioToHandle(res2);
                  }
                  return await streamAudioToHandle(res);
                } catch (e) {
                  if (e?.message === 'Aborted' || signal.aborted) { overlay.remove(); return; }
                  console.warn('[Audio] URL failed:', e);
                  // Try the NEXT mirror URL before giving up on the handle path
                  continue;
                }
              }
              // All mirror URLs failed for the handle path → blob fallback (default dir)
              audioBlobFallback();
            })();
          }
        } else {
          audioBlobFallback();
        }
      }, 500);
    };

    window.addEventListener("BILI_DOWNLOAD_ERROR", e => {
      overlay.setStep(T.dlFailTitle);
      overlay.setDetail(e?.detail?.message || T.dlFail);
      overlay.done();
    });

    // ============================================================
    // 7b. Batch Download Flow (合集批量下载)
    // 方案 A(目录式) + C(blob 兜底):一次 showDirectoryPicker 拿目录,
    // 串行下载每集写入该目录;无目录句柄则退回浏览器默认下载目录逐个 blob。
    // 不复用 streamMerge(它含 confirm 弹窗与 fire-and-forget 分流,不适合批量循环),
    // 而是自包含实现:fetchBinBatch + FFmpeg 合并 + 写目录 / 流式分轨。
    // ============================================================
    const sleep = ms => new Promise(r => setTimeout(r, ms));

    const getMergeThresholdBatch = () => {
      const memGB = navigator.deviceMemory;
      if (!memGB) return 600 * 1024 * 1024;
      let mb;
      if (memGB >= 32) mb = 1800; else if (memGB >= 16) mb = 1200;
      else if (memGB >= 8) mb = 800; else mb = 500;
      return mb * 1024 * 1024;
    };
    const BATCH_MERGE_THRESHOLD = getMergeThresholdBatch();

    // FFmpeg 单例(批量循环复用,避免每集重新加载 24MB WASM)
    let _batchFFmpeg = null;
    const loadBatchFFmpeg = async () => {
      if (_batchFFmpeg) return _batchFFmpeg;
      const ffmpegUrl = window.__FFMPEG_URL__;
      if (ffmpegUrl && !window.FFmpeg) {
        await Promise.race([
          new Promise((res, rej) => {
            const s = document.createElement("script");
            s.src = ffmpegUrl;
            s.onload = () => { console.log("[Batch FFmpeg] ffmpeg.min.js loaded"); res(); };
            s.onerror = () => rej(new Error("ffmpeg.min.js failed"));
            (document.head || document.documentElement).appendChild(s);
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("ffmpeg.min.js load timeout")), 15000))
        ]);
      }
      if (!window.FFmpeg?.createFFmpeg) throw new Error("FFmpeg library not loaded");

      const requestFFmpegFromSW = () => new Promise((resolve, reject) => {
        const requestId = 'ffmpeg_batch_' + Date.now();
        const timeout = setTimeout(() => { window.removeEventListener('BILI_FFMPEG_RESPONSE', handler); reject(new Error("FFmpeg request timeout")); }, 25000);
        const handler = (e) => {
          if (e.detail?.requestId !== requestId) return;
          clearTimeout(timeout);
          window.removeEventListener('BILI_FFMPEG_RESPONSE', handler);
          if (e.detail?.success) resolve({ files: e.detail.files, extId: e.detail.extId });
          else reject(new Error("SW error: " + (e.detail?.error || "unknown")));
        };
        window.addEventListener('BILI_FFMPEG_RESPONSE', handler);
        window.dispatchEvent(new CustomEvent("BILI_TRIGGER_FFMPEG", { detail: { requestId } }));
      });
      const { files, extId } = await Promise.race([
        requestFFmpegFromSW(),
        new Promise((_, rej) => setTimeout(() => rej(new Error("SW request timeout")), 20000))
      ]);
      if (!files?.length || !extId) throw new Error("No FFmpeg files or extension ID from SW");
      const useMT = !!window.SharedArrayBuffer;
      // See loadFFmpeg: ST cores live in ffmpeg/st/ with canonical names.
      const corePath = useMT ? 'ffmpeg/ffmpeg-core.js' : 'ffmpeg/st/ffmpeg-core.js';
      const wasmPath = useMT ? 'ffmpeg/ffmpeg-core.wasm' : 'ffmpeg/st/ffmpeg-core.wasm';
      console.log("[Batch FFmpeg] Using", useMT ? "MT" : "ST", "core");
      const ffmpeg = window.FFmpeg.createFFmpeg({
        corePath: `chrome-extension://${extId}/${corePath}`,
        wasmPath: `chrome-extension://${extId}/${wasmPath}`,
        // Same reason as in loadFFmpeg: the ST core's entry point is _main.
        ...(useMT ? {} : { mainName: "main" }),
        log: true
      });
      await Promise.race([ffmpeg.load(), new Promise((_, rej) => setTimeout(() => rej(new Error("ffmpeg.load() timeout")), 30000))]);
      console.log("[Batch FFmpeg] loaded OK");
      _batchFFmpeg = ffmpeg;
      return _batchFFmpeg;
    };

    // 下载到内存(带进度),逻辑同 streamMerge.fetchBin
    const fetchBinBatch = async (urls, label) => {
      if (!Array.isArray(urls)) urls = [urls];
      let lastError = null;
      for (let i = 0; i < urls.length; i++) {
        const url = urls[i];
        try {
          let res;
          try {
            res = await fetch(url, { credentials: "include", referrer: location.href, referrerPolicy: "strict-origin-when-cross-origin", signal });
            if (res?.status === 403 || !res?.ok) res = await fetch(url, { credentials: "omit", referrer: "https://www.bilibili.com/", referrerPolicy: "strict-origin-when-cross-origin", signal });
          } catch (e) {
            res = await fetch(url, { credentials: "omit", referrer: "https://www.bilibili.com/", referrerPolicy: "strict-origin-when-cross-origin", signal });
          }
          if (!res?.ok || !res?.body) throw new Error(`${label} fetch failed, status: ${res?.status}`);
          // Same mirror-bounce guard as fetchBin: a redirect off the
          // allowlisted hosts drops the Referer and will 403.
          const bouncedTo = redirectedSomewhereUnknown(res, url);
          if (bouncedTo) {
            console.warn(`[Batch] ${label} mirror redirected to unlisted host, skipping:`, bouncedTo.split('/')[2]);
            lastError = new Error(`redirected to ${bouncedTo}`);
            continue;
          }
          const total = Number(res.headers.get("content-length")) || 0;
          if (total > 0 && total > BATCH_MERGE_THRESHOLD) throw new Error(`FILE_TOO_LARGE:${label}:${total}`);
          const reader = res.body.getReader();
          const chunks = []; let loaded = 0; const start = performance.now(); let lastUpd = 0;
          while (true) {
            if (signal.aborted) throw new Error("Aborted");
            const { done, value } = await raceRead(reader);
            if (done) break;
            chunks.push(value); loaded += value.length;
            // Memory guard for chunked transfer (no Content-Length) — same as fetchBin
            if (!total && loaded > BATCH_MERGE_THRESHOLD) {
              throw new Error(`FILE_TOO_LARGE:${label}:${loaded}`);
            }
            const now = performance.now();
            if (now - lastUpd > 200) {
              lastUpd = now;
              const elapsed = (now - start) / 1000;
              const pct = total ? (loaded / total) * 100 : 0;
              overlay.setDetail(`${label}: ${fmtBytes(loaded)}/${fmtBytes(total)} (${fmtBytes(loaded/Math.max(0.1,elapsed))}/s) ${pct.toFixed(0)}%`);
            }
          }
          const buf = new Uint8Array(loaded);
          let off = 0; for (const c of chunks) { buf.set(c, off); off += c.length; }
          return buf;
        } catch (e) {
          lastError = e;
          if (signal.aborted) throw e;
        }
      }
      throw lastError || new Error(`${label} fetch failed`);
    };

    // 写入目录(或 blob 兜底)
    const writeToDir = async (dirHandle, name, data) => {
      if (dirHandle) {
        try {
          const fh = await dirHandle.getFileHandle(name, { create: true });
          const w = await fh.createWritable();
          await w.write(data);
          await w.close();
          return true;
        } catch (e) { console.warn('[Batch] dir write failed, blob fallback:', name, e); }
      }
      saveBlob(data, name);
      return false;
    };

    // 删除目录里的文件(尽力而为,失败不抛)。用于清理失败镜像留下的残骸。
    // 注意:abort() 只丢弃已写入内容,create(create:true) 建出的 0 字节文件
    // 仍会留在磁盘上,必须显式 removeEntry。
    const tryRemoveFile = async (dirHandle, name) => {
      if (!dirHandle) return;
      try { await dirHandle.removeEntry(name); } catch (_) {}
    };

    // 流式写入目录(大文件边下边写,避免 OOM);无目录则读入内存 blob 兜底
    // 失败时必须 abort() 掉 writable:createWritable() 会一直持有该文件的写锁,
    // 不 abort/close 就直接重试下一个镜像的话,后续 getFileHandle()+createWritable()
    // 会抛 NoModificationAllowedError,导致该轨道永久失败并在磁盘留下半成品。
    const streamToDir = async (urls, dirHandle, name, label) => {
      if (!Array.isArray(urls)) urls = [urls];
      for (const url of urls) {
        let writable = null;
        try {
          if (signal.aborted) throw new Error("Aborted");
          let res;
          try {
            res = await fetch(url, { credentials: "include", referrer: location.href, referrerPolicy: "strict-origin-when-cross-origin", signal });
            if (res?.status === 403 || !res?.ok) res = await fetch(url, { credentials: "omit", referrer: "https://www.bilibili.com/", referrerPolicy: "strict-origin-when-cross-origin", signal });
          } catch (e) {
            res = await fetch(url, { credentials: "omit", referrer: "https://www.bilibili.com/", referrerPolicy: "strict-origin-when-cross-origin", signal });
          }
          const total = Number(res.headers.get("content-length")) || 0;
          if (!res.ok || !res.body) continue;
          if (dirHandle) {
            const fh = await dirHandle.getFileHandle(name, { create: true });
            writable = await fh.createWritable();
          }
          const reader = res.body.getReader();
          const chunks = []; let loaded = 0; const start = performance.now(); let lastUpd = 0;
          while (true) {
            if (signal.aborted) throw new Error("Aborted");
            const { done, value } = await raceRead(reader);
            if (done) break;
            if (writable) await writable.write(value);
            else chunks.push(value);
            loaded += value.length;
            const now = performance.now();
            if (now - lastUpd > 200) {
              lastUpd = now;
              const elapsed = (now - start) / 1000;
              const pct = total ? (loaded / total) * 100 : 0;
              _prog.v = `${label}: ${fmtBytes(loaded)}/${fmtBytes(total)} ${pct.toFixed(0)}%`;
              _updateDetail();
            }
          }
          // CDN 提前断开(chunked 截断)时 reader 会正常 done,但字节数不足;
          // 这种半成品 mux 播放器打不开,必须当失败处理并换镜像。
          if (total > 0 && loaded < total) {
            throw new Error(`INCOMPLETE: ${loaded}/${total} bytes`);
          }
          if (writable) { await writable.close(); writable = null; }
          else {
            const buf = new Uint8Array(loaded);
            let off = 0; for (const c of chunks) { buf.set(c, off); off += c.length; }
            saveBlob(buf, name);
          }
          _prog.v = `${label}: ✓`; _updateDetail();
          return true;
        } catch (e) {
          // 先丢弃写到一半的内容,释放文件锁,再删掉残骸,然后换下一个镜像
          try { if (writable) await writable.abort(); } catch (_) {}
          writable = null;
          await tryRemoveFile(dirHandle, name);
          if (e?.message === 'Aborted' || signal.aborted) throw e;
          console.warn(`[Batch] stream ${label} URL failed:`, e);
        }
      }
      return false;
    };

    // HEAD/Range 探测单轨道大小
    const probeSizeBatch = async (url) => {
      try {
        const r = await fetch(url, { method: 'HEAD', credentials: 'include', referrer: location.href, referrerPolicy: 'strict-origin-when-cross-origin', signal });
        if (r.ok) { const cl = Number(r.headers.get('content-length')); if (cl) return cl; }
      } catch (_) {}
      try {
        const r = await fetch(url, { headers: { 'Range': 'bytes=0-0' }, credentials: 'include', referrer: location.href, referrerPolicy: 'strict-origin-when-cross-origin', signal });
        if (r.ok || r.status === 206) { const cr = r.headers.get('content-range'); if (cr) { const m = cr.match(/\/(\d+)/); if (m) return Number(m[1]); } }
      } catch (_) {}
      return 0;
    };

    // 下载单集(单次尝试)。返回:
    //   true      成功
    //   'skip'    不可恢复的失败(如 blob 模式下的超大文件),重试没有意义
    //   false     可重试的失败(403 / 网络中断 / 截断 / 写盘失败)
    // 每次尝试都重新调 resolveEpisodeDash 拿全新的签名地址 —— B 站 CDN 地址
    // 有有效期且按 IP 限流,批量连拉十几集后旧地址会整批回 403。
    const batchDownloadEpisodeOnce = async (ep, epIdx, total, dirHandle, collectionTitle) => {
      overlay.setBatchInfo(`${T.batchDl}: ${epIdx+1}/${total} - ${ep.title || ''}`);
      overlay.setBatchProgress(Math.round(epIdx / total * 100));
      overlay.setProgress(0);

      // 1. 解析 dash
      overlay.setStep(T.parse);
      let dash;
      try {
        dash = await Promise.race([resolveEpisodeDash(ep), new Promise((_, r) => setTimeout(() => r(new Error("超时")), 15000))]);
      } catch (e) { console.warn('[Batch] resolve failed:', ep.title, e); return false; }
      if (!dash?.video?.length || !dash?.audio?.length) { console.warn('[Batch] no dash:', ep.title); return false; }

      // 2. 选轨
      const vUrl = pickBestVideo(dash.video, preferHDR);
      const aPick = pickBestAudio(dash.audio);
      const aUrl = aPick.url;
      const vTrack = (dash.video || []).find(x => (x.baseUrl||x.base_url||x.url) === vUrl) || dash.video[0];
      let vAllUrls = getAllUrls(vTrack);
      const vPool = (dash.video || []).filter(x => preferHDR ? isHdr(x) : !isHdr(x));
      for (const t of vPool) for (const u of getAllUrls(t)) if (!vAllUrls.includes(u)) vAllUrls.push(u);
      let aAllUrls = aPick.urls?.length ? aPick.urls : getAllUrls(aPick.track || dash.audio[0]);
      for (const t of dash.audio || []) for (const u of getAllUrls(t)) if (!aAllUrls.includes(u)) aAllUrls.push(u);
      if (!vUrl || !aUrl) return false;

      // 3. 文件名
      const epTitle = await getEpTitle(ep);
      const base = safeName(collectionTitle || 'bilibili');
      const fname = `${base}_P${epIdx+1}_${safeName(epTitle)}`;

      // 4. 探测大小
      const [vSize, aSize] = await Promise.all([probeSizeBatch(vUrl).catch(()=>0), probeSizeBatch(aUrl).catch(()=>0)]);
      const estTotal = vSize + aSize;

      // 4b. blob 兜底模式(无目录句柄)下,大文件没法流式写盘(a.download 需要完整 Blob),
      //    硬读内存会 OOM。改为跳过 + 提示用户选目录。
      if (!dirHandle && estTotal > 0 && estTotal > BATCH_MERGE_THRESHOLD) {
        overlay.setStep(T.batchTooLarge);
        overlay.setDetail(T.batchBlobTooLarge);
        console.warn('[Batch] ep too large for blob fallback, skipping:', ep.title, fmtBytes(estTotal));
        return 'skip';
      }

      // 5a. 大文件 → 分轨流式写入目录(仅 dirHandle 模式;blob 模式已在 4b 拦截)
      if (estTotal > 0 && estTotal > BATCH_MERGE_THRESHOLD) {
        overlay.setStep(T.batchTooLarge);
        _prog.v = ''; _prog.a = '';
        const vName = `${T.video}-${fname}.mp4`;
        const aName = `${T.audio}-${fname}.m4a`;
        const vOk = await streamToDir(vAllUrls, dirHandle, vName, T.video);
        if (signal.aborted) throw new Error("Aborted");
        // 视频轨失败就不要单独产出音频:用户看到的会是一集"只有声音"的文件,
        // 而且计数里记为成功。清掉残骸并按失败上报,方便用户重试该集。
        if (!vOk) {
          await tryRemoveFile(dirHandle, vName);
          console.warn('[Batch] video track failed, skipping audio for:', ep.title);
          return false;
        }
        const aOk = await streamToDir(aAllUrls, dirHandle, aName, T.audio);
        // 音频失败时保留视频(单独可播),但该集整体算失败,便于用户察觉
        return aOk;
      }

      // 5b. 小文件 → 内存合并
      overlay.setStep(`${T.dlStep}${T.video}...`);
      let vBin, aBin;
      try {
        vBin = await fetchBinBatch(vAllUrls, T.video);
        overlay.setStep(`${T.dlStep}${T.audio}...`);
        aBin = await fetchBinBatch(aAllUrls, T.audio);
      } catch (e) {
        if (e?.message === 'Aborted' || signal.aborted) throw e;
        console.warn('[Batch] fetchBin failed, splitting:', e);
        // 无目录句柄时不能流式分轨(会 OOM),跳过该集
        if (!dirHandle) {
          overlay.setStep(T.batchTooLarge);
          overlay.setDetail(T.batchBlobTooLarge);
          return 'skip';
        }
        const vName = `${T.video}-${fname}.mp4`;
        const aName = `${T.audio}-${fname}.m4a`;
        const vOk = await streamToDir(vAllUrls, dirHandle, vName, T.video);
        if (signal.aborted) throw new Error("Aborted");
        if (!vOk) {
          await tryRemoveFile(dirHandle, vName);
          console.warn('[Batch] video track failed, skipping audio for:', ep.title);
          return false;
        }
        const aOk = await streamToDir(aAllUrls, dirHandle, aName, T.audio);
        return aOk;
      }

      // 实际大小超阈值 → 分轨写(此时数据已在内存,writeToDir 不再累积)
      if (vBin.byteLength + aBin.byteLength > BATCH_MERGE_THRESHOLD) {
        overlay.setStep(T.batchTooLarge);
        const vName = `${T.video}-${fname}.mp4`;
        const aName = `${T.audio}-${fname}.m4a`;
        // 注意:writeToDir 失败会降级 saveBlob(文件进浏览器下载目录)并返回 false,
        // 所以 false 表示"换了保存位置",不代表该轨道失败 —— 不能用它判断成败。
        // 但这里两条轨道都已经完整拿到,不存在"视频失败只剩音频"的情况。
        const vOk = await writeToDir(dirHandle, vName, vBin);
        const aOk = await writeToDir(dirHandle, aName, aBin);
        vBin = null; aBin = null;
        // 视频落到默认目录时,用户选定的文件夹里可能已留下一个 0 字节条目。
        if (!vOk && dirHandle) await tryRemoveFile(dirHandle, vName);
        return vOk && aOk;
      }

      // FFmpeg 合并
      overlay.setStep(T.merge); overlay.setProgress(85);
      try {
        const ffmpeg = await loadBatchFFmpeg();
        ffmpeg.FS("writeFile", "v.m4s", vBin);
        ffmpeg.FS("writeFile", "a.m4s", aBin);
        await ffmpeg.run("-i", "v.m4s", "-i", "a.m4s", "-c", "copy", "out.mp4");
        const out = ffmpeg.FS("readFile", "out.mp4");
        ffmpeg.FS("unlink", "out.mp4"); ffmpeg.FS("unlink", "v.m4s"); ffmpeg.FS("unlink", "a.m4s");
        vBin = null; aBin = null;
        await writeToDir(dirHandle, `${fname}.mp4`, out);
        return true;
      } catch (e) {
        if (e?.message === 'Aborted' || signal.aborted) throw e;
        console.warn('[Batch] merge failed, splitting:', e);
        // 清理 FFmpeg FS 残留文件,避免下集复用单例时脏数据
        try { _batchFFmpeg?.FS("unlink", "out.mp4"); } catch (_) {}
        try { _batchFFmpeg?.FS("unlink", "v.m4s"); } catch (_) {}
        try { _batchFFmpeg?.FS("unlink", "a.m4s"); } catch (_) {}
        // 合并失败降级为分轨保存。此时两轨数据都还在内存里,所以不能只写
        // 成功的那一条:必须两轨都真正落位,否则用户会拿到半套文件。
        if (vBin && aBin) {
          const vName = `${T.video}-${fname}.mp4`;
          const aName = `${T.audio}-${fname}.m4a`;
          const vOk = await writeToDir(dirHandle, vName, vBin);
          const aOk = await writeToDir(dirHandle, aName, aBin);
          vBin = null; aBin = null;
          if (!vOk && dirHandle) await tryRemoveFile(dirHandle, vName);
          return vOk && aOk;
        }
        return false;
      }
    };

    // 重试包装:失败后退避 3s,重新解析(拿新签名地址)再试一次。
    // 只重试可恢复的失败;'skip' 直接上报失败,避免无谓地拖长批量时间。
    const BATCH_RETRY_DELAY_MS = 3000;
    const BATCH_MAX_ATTEMPTS = 2; // 首次 + 1 次重试
    const batchDownloadEpisode = async (ep, epIdx, total, dirHandle, collectionTitle) => {
      for (let attempt = 1; attempt <= BATCH_MAX_ATTEMPTS; attempt++) {
        if (signal.aborted) throw new Error("Aborted");
        if (attempt > 1) {
          overlay.setStep(T.batchRetrying);
          overlay.setDetail(ep.title || '');
          // 等一会儿再重新解析:B 站的 403 多是短时限流,立刻重试大概率还是 403
          await sleep(BATCH_RETRY_DELAY_MS);
          if (signal.aborted) throw new Error("Aborted");
        }
        const r = await batchDownloadEpisodeOnce(ep, epIdx, total, dirHandle, collectionTitle);
        if (r === true) return true;
        if (r === 'skip') return false;
        if (attempt < BATCH_MAX_ATTEMPTS) {
          console.warn(`[Batch] episode attempt ${attempt} failed, retrying with fresh URLs:`, ep.title);
        }
      }
      console.warn('[Batch] episode failed after retries:', ep.title);
      return false;
    };

    // 批量下载主流程
    const runBatch = async () => {
      overlay.setBatchMode(true);
      overlay.setStep(T.parse);

      // 1. 获取分集列表
      const episodes = await getCollectionEpisodes();
      if (!episodes || episodes.length < 2) {
        overlay.setStep(T.errTitle);
        overlay.setDetail(T.batchNoCollection);
        overlay.done();
        setTimeout(() => overlay.remove(), 4000);
        return;
      }

      // 2. 多选分集
      const mpi = getMultiPartInfo();
      const selected = await showBatchSelector(
        episodes.map((ep) => ({ part: ep.title, cid: ep.cid, epId: ep.epId })),
        mpi?.currentIndex || 0
      );
      if (!selected || !selected.length) { overlay.setStep(T.canceled); setTimeout(() => overlay.remove(), 2000); return; }

      // 3. 选择目录(必须在用户手势链内 —— 此处仍在 popup 点击注入的激活窗口中)
      // 选不了/取消 → 不直接失败,改走 blob 兜底(文件进浏览器默认下载目录)
      let dirHandle = null;
      if (window.showDirectoryPicker) {
        try {
          dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
          console.log('[Batch] dirHandle:', dirHandle.name);
        } catch (e) {
          if (e?.name === 'AbortError') {
            // 用户取消目录选择 → 询问是否改用默认下载目录
            const goBlob = confirm(T.batchDirAbortFallback);
            if (!goBlob) { overlay.setStep(T.canceled); setTimeout(() => overlay.remove(), 2000); return; }
            // 继续走 blob 兜底(dirHandle 保持 null)
          } else {
            // 系统目录等拒绝 → 询问是否改用默认下载目录
            console.warn('[Batch] dir picker rejected:', e);
            const goBlob = confirm(T.batchDirRejectedFallback);
            if (!goBlob) { overlay.setStep(T.canceled); setTimeout(() => overlay.remove(), 2000); return; }
          }
        }
      } else {
        // 浏览器不支持 showDirectoryPicker,直接 blob 兜底
        const goBlob = confirm(T.batchNoDirPickerFallback);
        if (!goBlob) { overlay.setStep(T.canceled); setTimeout(() => overlay.remove(), 2000); return; }
      }
      overlay.setDetail(dirHandle ? `${T.batchPickDir}: ${dirHandle.name}` : T.batchNoDirHint);

      // 4. 合集标题(用于命名) —— 由 getCollectionEpisodes 写入 _batchCollectionTitle
      //    这是合集/季名(如"世界奇葩史"),不是当前播放集标题
      let collectionTitle = _batchCollectionTitle;
      if (!collectionTitle) {
        // 兜底:_batchCollectionTitle 没拿到时,用 BV/season 号,绝不用 document.title
        const bvMatch = location.pathname.match(/\/video\/(BV[\w]+)/i);
        const ssMatch = location.pathname.match(/\/bangumi\/play\/ss(\d+)/i);
        collectionTitle = bvMatch ? bvMatch[1] : (ssMatch ? `ss${ssMatch[1]}` : 'bilibili');
      }

      // 5. 串行下载(集间间隔 1.5s 防风控)
      let ok = 0, fail = 0;
      const failedNames = [];
      for (let i = 0; i < selected.length; i++) {
        if (signal.aborted) break;
        const epIdx = selected[i];
        const ep = episodes[epIdx];
        try {
          const success = await batchDownloadEpisode(ep, i, selected.length, dirHandle, collectionTitle);
          if (success) ok++; else { fail++; failedNames.push(ep?.title || `P${i+1}`); }
        } catch (e) {
          if (e?.message === 'Aborted' || signal.aborted) break;
          console.warn('[Batch] episode failed:', ep?.title, e);
          fail++; failedNames.push(ep?.title || `P${i+1}`);
        }
        // 2s 间隔(原 1.5s):连续拉流更容易触发 CDN 限流,放宽一点
        if (i < selected.length - 1 && !signal.aborted) await sleep(2000);
      }

      // 6. 完成
      overlay.setBatchProgress(100);
      overlay.setProgress(100);
      overlay.setStep(T.batchDone);
      // 列出失败集名(最多 5 个),否则用户只知道"N 集失败"却不知道是哪几集
      const failList = failedNames.slice(0, 5).join('、') + (failedNames.length > 5 ? '…' : '');
      overlay.setDetail(fail === 0 ? `${ok}/${selected.length}` : `${ok}/${selected.length} (${fail} ${T.batchEpFail}: ${failList})`);
      overlay.done();
      if (ok > 0) maybeInviteReview();
    };

    // ============================================================
    // 8. Main Flow
    // ============================================================
    overlay.setStep(T.parse);

    // 批量模式:走合集批量流程,跳过单次下载
    if (window.__BILI_BATCH__) {
      await runBatch();
      return;
    }

    const mpi = getMultiPartInfo();
    let selIdx = 0, selPage = null;
    if (mpi?.pages?.length > 1) {
      const sel = await showPartSelector(mpi.pages, mpi.currentIndex);
      if (!sel) { overlay.setStep(T.canceled); setTimeout(() => overlay.remove(), 2000); return; }
      selIdx = sel.index; selPage = sel.page;
    }

    let dash;
    try {
      // resolveBilibili may issue up to three serial requests (season → playurl
      // → pgc playurl), each with its own 8s fetchWithTimeout. A 10s outer cap
      // cut those chains off on slow pages; 30s leaves room for all three.
      dash = await Promise.race([resolveBilibili(selPage?.cid, selPage?.epId), new Promise((_, r) => setTimeout(() => r(new Error("超时")), 30000))]);
    } catch(e) {
      overlay.setStep(T.parseErr); overlay.setDetail(e.message); overlay.done(); return;
    }
    if (!dash) {
      // 把黑盒的"未找到视频流信息"变成可诊断的提示:风控限流 / durl 非DASH视频
      if (_lastResolveFailReason === 'risk') {
        overlay.setStep(T.parseErr); overlay.setDetail(T.riskControl); overlay.done();
        setTimeout(() => overlay.remove(), 8000); return;
      }
      if (typeof _lastResolveFailReason === 'string' && _lastResolveFailReason.startsWith('durl:')) {
        // durl(FLV/MP4 直链)视频:直接下载 mp4,无需合并
        try {
          const direct = JSON.parse(_lastResolveFailReason.slice(5));
          const urls = collectDirectUrls(direct);
          if (urls.length) {
            const dName = safeName((document.title || 'bilibili_video').replace('_bilibili', ''));
            overlay.setStep(T.browserDl); overlay.setProgress(90);
            overlay.setDetail(T.durlMode);
            fetchToBlob(urls, `${dName}.mp4`);
            overlay.done();
            return;
          }
        } catch (_) {}
      }
      overlay.setStep(T.noInfo); overlay.setDetail(T.noInfoDetail); overlay.done(); setTimeout(() => overlay.remove(), 6000); return;
    }

    const vArr = dash.video, aArr = dash.audio;
    console.log('[BiliDown] preferHDR:', preferHDR, '| Total video tracks:', vArr?.length);
    if (vArr) {
      vArr.forEach((t, i) => {
        const cs = String(t.codecs || '');
        const bw = t.bandwidth || 0;
        const hdr = isHdr(t);
        console.log(`  Track ${i}: ${cs} ${hdr ? 'HDR' : 'SDR'} bw=${bw}`);
      });
    }
    const vUrl = pickBestVideo(vArr, preferHDR);
    const aPick = pickBestAudio(aArr);
    const aUrl = aPick.url;
    const vTrack = (vArr || []).find(x => (x.baseUrl || x.base_url || x.url) === vUrl) || vArr?.[0];
    const aTrack = aPick.track || aArr?.[0];

    // Collect backup URLs ONLY from the target pool (SDR or HDR) to avoid quality mismatch
    const vPool = (vArr || []).filter(x => preferHDR ? isHdr(x) : !isHdr(x));
    let vAllUrls = getAllUrls(vTrack);
    for (const t of vPool) {
      for (const u of getAllUrls(t)) {
        if (!vAllUrls.includes(u)) vAllUrls.push(u);
      }
    }
    let aAllUrls = aPick.urls?.length ? aPick.urls : getAllUrls(aTrack);
    for (const t of aArr || []) {
      for (const u of getAllUrls(t)) {
        if (!aAllUrls.includes(u)) aAllUrls.push(u);
      }
    }
    
    console.log("[BiliDown] vAllUrls:", vAllUrls.length, "aAllUrls:", aAllUrls.length);

    const rawTitle = document.title?.replace("_bilibili", "") || "bilibili_video";
    let vTitle = null;
    try { vTitle = window.__INITIAL_STATE__?.videoData?.title || window.__INITIAL_STATE__?.h1Title; } catch (_) {}
    if (!vTitle) { const mt = document.querySelector('meta[property="og:title"]'); if (mt?.content) vTitle = mt.content; }
    if (!vTitle) { const h1 = document.querySelector("h1"); const t = h1 && (h1.getAttribute("title") || h1.textContent); if (t) vTitle = t; }
    if (!vTitle) {
      try { const info = await getBvid(); if (info?.bvid) {
        const vr = await fetchWithTimeout(`https://api.bilibili.com/x/web-interface/view?bvid=${info.bvid}`, { credentials: "include" });
        const vj = await vr.json(); if (vj?.data?.title) vTitle = vj.data.title;
      }} catch (_) {}
    }
    if (vTitle) vTitle = String(vTitle).trim();

    let fname = safeName(vTitle || rawTitle);
    if (selPage) { const pn = selPage.part || selPage.title || `P${selIdx+1}`; fname = `${fname}_P${selIdx+1}_${safeName(pn)}`; }

    if (!vUrl || !aUrl) { overlay.setStep(T.noTrack); overlay.setDetail(T.noTrackDetail); overlay.done(); return; }

    console.log("[BiliDown] vUrl:", !!vUrl, "aUrl:", !!aUrl, "fname:", fname);

    // Use streaming merge approach
    try {
      await streamMerge({ vUrl, aUrl, filename: fname, vAllUrls, aAllUrls });
    } catch(e) {
      console.error("[BiliDown] streamMerge error:", e);
      if (e?.name === 'AbortError' || e?.message === 'Aborted') {
        overlay.setStep(T.canceled); setTimeout(() => overlay.remove(), 2000); return;
      }
      overlay.setStep(T.browserDl); overlay.setProgress(90);
      overlay.setDetail("分流下载中...");
      fetchToBlob(vAllUrls, `${T.video}-${fname}.mp4`);
      setTimeout(() => fetchToBlob(aAllUrls, `${T.audio}-${fname}.m4a`), 500);
    }

  } catch(err) {
    console.error("[BilibiliDownloader] Fatal:", err);
    // 先显示错误再 teardown(否则 overlay 已被拆掉,用户看不到原因)
    const el = document.getElementById("bili-download-overlay");
    if (el) {
      const d = el.querySelector("div:nth-child(4)");
      if (d) d.textContent = err?.message || String(err);
    } else {
      alert("脚本错误: " + (err?.message || String(err)));
    }
    try { teardown(); } catch (_) {}
  }
})();
