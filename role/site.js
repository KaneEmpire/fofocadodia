/* Site settings. Change here, not in the code. */
window.ROLE_SITE = {
  name: 'Rolê',
  // The address the "Convidar" button shares.
  shareUrl: 'https://fofocadodia.com.br/role/',
  // Free public counter (same service as Fofoca do Dia). Empty string turns counting off.
  counter: { abacus: 'role-rio-beta' },
  // Owner's own Google Form link for feedback. Empty hides the button.
  feedbackUrl: '',
  // Banner 320x50 at the bottom (under the tab bar). on: false shows our own banner (house).
  // To turn on: the owner creates an Adsterra Banner 320x50 unit for THIS domain (adult ads off),
  // pastes its code in html, and sets on: true. Not before: see docs/SPEC.md "Banner".
  // Adsterra unit "320x50_1" (id 32621112) on the website fofocadodia.com.br (id 6247469), adult ads OFF,
  // created 2026-12-02 on the owner's word ("tenta incluir o banner agora").
  // top: true also shows the same unit at the top of the screen (owner 2026-12-02, layout.js).
  // Off since 2026-12-24 (owner: invite in its place). The top space shows houseTop, the bottom one shows house.
  ad: { on: false, top: true, width: 320, height: 50,
        html: `<script>atOptions = {'key':'d330acb2b06de32073be61e426004a51','format':'iframe','height':50,'width':320,'params':{}};<\/script><script data-cfasync="false" src="https://bauval.org/22/d330acb2b06de32073be61e426004a51"><\/script>`,
        // 2026-12-24 (owner, launch review): the bottom space leads to the channel; the invite says who gets the Mates and when.
        house: { text: '▶ Novela da Fofoca no YouTube: fofoca nova todo dia', url: 'https://www.youtube.com/@Novela.da.Fofoca' },
        houseTop: { text: '🧉 Chame um amigo: ele ganha 5 Mates, e você também ao adicionar o código dele', convite: true } },
  // Phone app only (app-video.js). Empty or test: true = Google's test videos, which earn nothing. After the owner
  // creates the AdMob rewarded unit: rewardedId: 'ca-app-pub-…/…', test: false.
  appVideo: { rewardedId: '', interstitialId: '', test: true },
  // The video before a minigame comes at most once in this many seconds (0 = every time).
  minigameVideoSecs: 180,
  // Login and cloud save (Supabase free plan, see docs/LOGIN_SETUP.md). Both empty = no login button.
  // url = the Project URL, anonKey = the public anon key (never the service_role key).
  cloud: { url: 'https://iknnsyimjallpprecxss.supabase.co', anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imlrbm5zeWltamFsbHBwcmVjeHNzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNTM1NzIsImV4cCI6MjExMTgyOTU3Mn0.ENEa8PLk9qA5OVZWe5KItXqnbZIQRvGA0FbfzFEimKs' }, // anon key is public by design (RLS protects data)
  // Keep the game stored on the phone (sw.js). false = every phone drops the stored copy on its next open.
  cache: true,
  // Final art goes in art/game/<id>.png; missing files fall back to drawn placeholders.
  artDir: 'art/game/'
};
