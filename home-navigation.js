(()=>{
// Initialize the compact menu immediately after the header is parsed.
const menu = document.querySelector('.home-menu');
const nav = document.getElementById('home-nav');
const mobile = matchMedia('(max-width: 900px)');
const expanded = () => menu.getAttribute('aria-expanded') === 'true';
const closeMenu = () => menu.setAttribute('aria-expanded', 'false');

menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', String(!expanded()));
});
nav.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && expanded()) {
    closeMenu();
    menu.focus();
  }
});
function dismissOutside(event) {
  if (expanded() && !menu.contains(event.target) && !nav.contains(event.target)) closeMenu();
}
document.addEventListener('focusin', dismissOutside);
document.addEventListener('pointerdown', dismissOutside);
mobile.addEventListener('change', closeMenu);


})();
