(() => {
  const finder = document.querySelector('.finder');
  const input = finder.querySelector('input');
  const clear = finder.querySelector('button');
  const status = finder.querySelector('[role=status]');
  const groups = Array.from(document.querySelectorAll('main section'), section => ({
    section,
    jump: document.querySelector(`#directory a[href="#${section.id}"]`),
    entries: Array.from(section.querySelectorAll('article'), article => ({
      article,
      text: (article.id + ' ' + article.textContent).toLowerCase()
    }))
  }));

  function filter() {
    const query = input.value.toLowerCase().trim();
    const round = query.match(/^(?:第\s*)?(\d{1,2})\s*轮?$/);
    const terms = round ? [`round-${round[1].padStart(2, "0")}`] : query.split(/\s+/);
    let count = 0;
    for (const {section, jump, entries} of groups) {
      const before = count;
      for (const {article, text} of entries) {
        article.hidden = !terms.every(term => text.includes(term));
        if (!article.hidden) count++;
      }
      section.hidden = jump.hidden = count === before;
    }
    status.textContent = count ? `共 ${count} 轮` : '没有匹配结果，请清空或更换关键词。';
    clear.disabled = !input.value;
  }

  function reset() {
    input.value = '';
    filter();
  }

  clear.addEventListener('click', () => {
    reset();
    input.focus();
  });
  input.addEventListener('input', filter);
  document.querySelector('.picks').addEventListener('click', event => {
    const link = event.target.closest('a');
    if (link && document.getElementById(link.hash.slice(1))?.hidden) reset();
  });
  window.addEventListener('hashchange', () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.closest('[hidden]')) {
      reset();
      target.scrollIntoView();
    }
  });
  reset();
  finder.hidden = false;
})();
