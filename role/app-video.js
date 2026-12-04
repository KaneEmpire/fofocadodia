/* Rewarded videos in the phone app (owner, 2026-12-03: "transformar o jogo em app e incluir vídeos pra monetizar").
   Works only inside the Capacitor app, with the AdMob plugin (@capacitor-community/admob). On the website this file
   does nothing: window.RoleAppVideo.native is false. docs/SPEC.md "App Android".
   Until the owner's own AdMob unit is in site.js (appVideo.rewardedId, test: false), Google's public TEST unit is
   used, which earns nothing and is safe to tap. The prize is given only when AdMob reports the reward. */
(function () {
  'use strict';
  var TEST_UNIT = 'ca-app-pub-3940256099942544/5224354917'; // Google's published Android rewarded test unit
  var TEST_BETWEEN = 'ca-app-pub-3940256099942544/1033173712'; // Google's published Android interstitial test unit

  // cap = window.Capacitor (a stand-in in test-app-video.html), cfg = site.js appVideo.
  function make(cap, cfg) {
    cfg = cfg || {};
    var native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
    var AdMob = native && cap.Plugins && cap.Plugins.AdMob || null;
    var real = cfg.test === false && /^ca-app-pub-\d{10,20}\/\d{6,}$/.test(cfg.rewardedId || '');
    var unit = real ? cfg.rewardedId : TEST_UNIT;
    var realB = cfg.test === false && /^ca-app-pub-\d{10,20}\/\d{6,}$/.test(cfg.interstitialId || '');
    var unitB = realB ? cfg.interstitialId : TEST_BETWEEN, between_ = null;
    var started = null, busy = false, job = null;

    function on(name, fn) { AdMob.addListener(name, fn); }
    function finish(why) {
      var j = job; if (!j) return;
      job = null; busy = false;
      if (why === 'none') j.onNoVideo(); else if (why === 'closed') j.onClosed();
    }

    // Once: start the SDK, ask for consent where the law requires it (Google's form), listen for the results.
    function start() {
      if (started) return started;
      on('onRewardedVideoAdReward', function () { if (job && !job.paid) { job.paid = true; job.onReward(); } });
      on('onRewardedVideoAdDismissed', function () { finish(job && job.paid ? 'paid' : 'closed'); });
      on('onRewardedVideoAdFailedToLoad', function () { finish('none'); });
      on('onRewardedVideoAdFailedToShow', function () { finish('none'); });
      on('interstitialAdDismissed', function () { openNext(); preload(); });
      on('interstitialAdFailedToLoad', function () { openNext(); });
      on('interstitialAdFailedToShow', function () { openNext(); });
      started = Promise.resolve(AdMob.initialize({ initializeForTesting: !real, maxAdContentRating: 'Teen' }))
        .then(function () { return AdMob.requestConsentInfo ? AdMob.requestConsentInfo() : null; })
        .then(function (c) { return c && c.isConsentFormAvailable && c.status === 'REQUIRED' ? AdMob.showConsentForm() : null; })
        .catch(function () { /* no consent answer: the SDK itself then limits what it serves */ });
      return started;
    }

    function openNext() {
      var j = between_; if (!j) return;
      between_ = null; busy = false; j.next();
    }

    // The video before a minigame (AdMob interstitial: the user can close it; no prize). It is loaded ahead of time
    // (first on a phone it can take many seconds), so a tap never waits: ready = shown, not ready = the game opens.
    var loaded = false, loading = false;
    function preload() {
      if (!AdMob || loaded || loading) return;
      loading = true;
      start()
        .then(function () { return AdMob.prepareInterstitial({ adId: unitB, isTesting: !realB }); })
        .then(function () { loaded = true; loading = false; }, function () { loading = false; });
    }

    // false = no video this time (the caller opens the game itself). When true, next() runs once after the video.
    function between(next) {
      if (!AdMob || busy) return false;
      if (!loaded) { preload(); return false; }
      loaded = false; busy = true;
      var mine = between_ = { next: next };
      Promise.resolve(AdMob.showInterstitial()).catch(function () { if (between_ === mine) { openNext(); preload(); } });
      return true;
    }

    function play(opts) {
      if (!AdMob || busy) return false;
      busy = true;
      job = { paid: false, onReward: opts.onReward, onNoVideo: opts.onNoVideo || function () {}, onClosed: opts.onClosed || function () {} };
      var mine = job;
      start()
        .then(function () { return AdMob.prepareRewardVideoAd({ adId: unit, isTesting: !real }); })
        .then(function () { return AdMob.showRewardVideoAd(); })
        .catch(function () { if (job === mine) finish(mine.paid ? 'paid' : 'none'); });
      return true;
    }

    return { native: native, test: !real, unit: unit, ready: function () { return !!AdMob; }, play: play, between: between, preload: preload };
  }

  var api = make(window.Capacitor, (window.ROLE_SITE || {}).appVideo);
  api.make = make;
  window.RoleAppVideo = api;

  // In the app only: load the first minigame video now, and keep the game out from under the phone's status and
  // gesture bars (Android draws apps edge to edge).
  if (api.native) {
    var css = document.createElement('style');
    css.textContent = 'html.in-app #app{box-sizing:border-box;border-top:env(safe-area-inset-top) solid #2C2C2A;border-bottom:env(safe-area-inset-bottom) solid #2C2C2A}';
    document.head.appendChild(css);
    document.documentElement.classList.add('in-app');
    api.preload();
  }
})();
