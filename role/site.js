/* Site settings. Change here, not in the code. */
window.ROLE_SITE = {
  name: 'Rolê',
  // Free public counter (same service as Fofoca do Dia). Empty string turns counting off.
  counter: { abacus: 'role-rio-beta' },
  // Owner's own Google Form link for feedback. Empty hides the button.
  feedbackUrl: '',
  // Banner 320x50 at the bottom (under the tab bar). on: false shows our own banner (house).
  // To turn on: the owner creates an Adsterra Banner 320x50 unit for THIS domain (adult ads off),
  // pastes its code in html, and sets on: true. Not before: see docs/SPEC.md "Banner".
  ad: { on: false, width: 320, height: 50, html: '',
        house: { text: '🔎 Jogue também: Fofoca do Dia, o caça-palavras da fofoca', url: 'https://fofocadodia.com.br/' } },
  // Final art goes in art/game/<id>.png; missing files fall back to drawn placeholders.
  artDir: 'art/game/'
};
