document.addEventListener('blog:page', () => {
    const images = Array.from(document.querySelectorAll('.photo-row img'));
    if (!images.length || typeof HTMLDialogElement === 'undefined') return;
    const viewer = document.createElement('dialog');
    viewer.className = 'viewer';
    viewer.setAttribute('aria-label', '照片浏览');
    viewer.innerHTML = '<img alt=""><footer><button type="button">上一张</button><span aria-live="polite"></span><button type="button">下一张</button><button type="button">关闭</button></footer>';
    document.querySelector('main').append(viewer);
    const image = viewer.querySelector('img');
    const caption = viewer.querySelector('span');
    const [prev, next, close] = viewer.querySelectorAll('button');
    let index;
    function select(i) {
        index = (i + images.length) % images.length;
        image.src = images[index].src;
        image.alt = images[index].alt;
        caption.textContent = (index + 1) + ' / ' + images.length + '　' + image.alt;
    }
    images.forEach((photo, i) => {
        photo.parentElement.addEventListener('click', event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            select(i);
            viewer.showModal();
        });
    });
    let touch;
    viewer.addEventListener('touchstart', event => { touch = event.touches[0]; }, {passive:true});
    viewer.addEventListener('touchend', event => {
        if (!touch || event.touches.length) return;
        const dx = event.changedTouches[0].clientX - touch.clientX;
        const dy = event.changedTouches[0].clientY - touch.clientY;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 2) select(index - Math.sign(dx));
        touch = null;
    });
    prev.onclick = () => select(index - 1);
    next.onclick = () => select(index + 1);
    close.onclick = () => viewer.close();
    viewer.addEventListener('click', event => {
        if (event.target === viewer) viewer.close();
    });
    viewer.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft') select(index - 1);
        if (event.key === 'ArrowRight') select(index + 1);
    });
});
