document.addEventListener('blog:page', () => {
  const lab = document.getElementById('basket-lab');
  if (!lab) return;
  const slider = lab.querySelector('input');
  const count = lab.querySelector('b');
  const result = lab.querySelector('output');
  function calculate() {
    const bowls = slider.valueAsNumber;
    const extra = 2 * bowls;
    const change = extra - 20;
    const rate = (Math.abs(change) / 3000 * 100).toFixed(2);
    const summary = change === 0 ? '总支出不变' : (change > 0 ? '上涨 ' : '下降 ') + rate + '%';
    count.textContent = bowls;
    slider.setAttribute('aria-valuetext', '每月 ' + bowls + ' 次');
    result.textContent = '吃面多花 ' + extra + ' 元，通勤少花 20 元。合计 ' + (3000 + change) + ' 元，' + summary + '。';
  }
  slider.oninput = calculate;
  calculate();
  lab.hidden = false;
});
