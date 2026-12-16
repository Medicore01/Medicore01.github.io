document.ready = callback => document.addEventListener('DOMContentLoaded', callback);
document.ready(() => {
    const desktop = document.getElementById('switch_default');
    const mobile = document.getElementById('mobile-toggle-theme');
    function render(dark) {
        document.body.classList.toggle('dark-theme', dark);
        desktop.checked = dark;
        mobile.textContent = dark ? ' · 深色' : ' · 浅色';
        try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch {}
    }
    render(document.body.classList.contains('dark-theme'));
    desktop.addEventListener('change', () => render(desktop.checked));
    mobile.addEventListener('click', () => render(!desktop.checked));
});
