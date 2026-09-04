/* SnapNotes — youtube.js
 * YouTube DOM integration: watch-page detection, video element access,
 * metadata extraction, seeking, ad detection. Selector fallbacks are the
 * battle-tested set from v1.
 */
(function () {
  'use strict';
  const SN = window.SnapNotes;
  const { util } = SN;

  const SEL = {
    actions: [
      'ytd-watch-metadata #actions ytd-menu-renderer #top-level-buttons-computed',
      'ytd-watch-metadata #top-level-buttons-computed',
      '#actions #top-level-buttons-computed',
    ],
    player: ['#movie_player', 'ytd-player #container'],
    video: [
      '#movie_player video.html5-main-video',
      'ytd-watch-flexy video.html5-main-video',
      'video.html5-main-video',
    ],
    title: [
      'ytd-watch-metadata h1 yt-formatted-string',
      'ytd-watch-metadata h1',
      'h1.ytd-watch-metadata',
      '#above-the-fold #title h1',
    ],
    channel: [
      'ytd-watch-metadata #owner ytd-channel-name a',
      'ytd-video-owner-renderer ytd-channel-name a',
      '#owner #channel-name a',
    ],
  };

  function qs(list, root = document) {
    for (const s of list) {
      const el = root.querySelector(s);
      if (el) return el;
    }
    return null;
  }

  function firstText(list) {
    for (const s of list) {
      const t = document.querySelector(s)?.textContent?.trim();
      if (t) return t;
    }
    return '';
  }

  SN.yt = {
    SEL,

    isWatchPage(loc = window.location) { return loc.pathname === '/watch'; },

    videoId(loc = window.location) {
      if (!this.isWatchPage(loc)) return null;
      const v = new URLSearchParams(loc.search).get('v');
      return v && v.length ? v : null;
    },

    watchUrl(id) { return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`; },

    videoEl() { return qs(SEL.video); },

    playerEl() { return qs(SEL.player); },

    actionsBar() { return qs(SEL.actions); },

    isAdPlaying() {
      const p = document.getElementById('movie_player');
      return p?.classList.contains('ad-showing') ?? false;
    },

    isFullscreen() {
      return !!(document.fullscreenElement || document.webkitFullscreenElement);
    },

    isDarkMode() {
      return document.documentElement.hasAttribute('dark');
    },

    videoInfo(id) {
      const v = this.videoEl();
      const duration = v && Number.isFinite(v.duration) ? v.duration : 0;
      return {
        videoId: id,
        url: this.watchUrl(id),
        title: firstText(SEL.title) || document.title.replace(/ - YouTube$/, '').trim(),
        channel: firstText(SEL.channel),
        durationSec: duration,
      };
    },

    /** Metadata settles asynchronously on YouTube — retry briefly. */
    async videoInfoSettled(id, shouldAbort = () => false) {
      let info = this.videoInfo(id);
      for (let i = 0; i < 20; i += 1) {
        if (shouldAbort()) return info;
        const next = this.videoInfo(id);
        info = {
          videoId: id,
          url: next.url,
          title: next.title || info.title,
          channel: next.channel || info.channel,
          durationSec: next.durationSec || info.durationSec,
        };
        const complete = info.title !== '' && info.channel !== '' && info.durationSec > 0;
        if (complete || (i > 10 && info.title !== '')) break;
        await util.sleep(400);
      }
      if (!info.title) info.title = 'YouTube video';
      return info;
    },

    /** Seek to seconds, clamped, and bring the player back into view. */
    seek(sec) {
      const v = this.videoEl();
      if (!v) return;
      const dur = Number.isFinite(v.duration) ? v.duration : Number.POSITIVE_INFINITY;
      v.currentTime = util.clamp(sec, 0, dur - 0.1);
      const player = this.playerEl();
      if (player) {
        const r = player.getBoundingClientRect();
        const mostlyVisible = r.top >= -0.25 * r.height && r.top < 0.5 * window.innerHeight;
        if (!mostlyVisible) player.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },

    currentTime() {
      const v = this.videoEl();
      return v ? v.currentTime : 0;
    },
  };
})();
