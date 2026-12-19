document.addEventListener('blog:page', () => {
  const demo = document.getElementById('hamming-demo');
  if (!demo) return;
  const original = '011100101011000';
  const caption = document.createElement('strong');
  caption.textContent = '选择一位模拟传输错误，再点一次还原';
  const strip = document.createElement('div');
  strip.className = 'bit-strip';
  const status = document.createElement('output');
  status.setAttribute('aria-live', 'polite');
  let flipped = 0;
  const buttons = [...original].map((value, i) => {
    const pos = original.length - i;
    const button = document.createElement('button');
    button.type = 'button';
    if ([1, 2, 4, 8].includes(pos)) button.className = 'parity';
    button.addEventListener('click', () => render(flipped === pos ? 0 : pos));
    strip.append(button);
    return button;
  });

  function render(position) {
    flipped = position;
    let syndrome = 0;
    buttons.forEach((button, i) => {
      const pos = original.length - i;
      const bit = Number(original[i]) ^ Number(pos === flipped);
      if (bit) syndrome ^= pos;
      const label = document.createElement('small');
      label.textContent = pos;
      button.replaceChildren(label, String(bit));
      button.setAttribute('aria-label', '第 ' + pos + ' 位，值为 ' + bit);
      button.setAttribute('aria-pressed', String(pos === flipped));
    });
    const binary = syndrome.toString(2).padStart(4, '0');
    const groups = [8, 4, 2, 1].filter(p => syndrome & p).map(p => 'P' + p);
    status.textContent = syndrome
      ? groups.join('、') + ' 校验失败，指误字 ' + binary + '，错误在第 ' + syndrome + ' 位。'
      : '指误字 0000，四组校验都通过。';
  }
  demo.append(caption, strip, status);
  render(6);
  demo.hidden = false;
});
