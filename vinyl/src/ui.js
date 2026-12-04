export const $ = (selector) => document.querySelector(selector);
export const pad = (n) => String(n).padStart(2, '0');
export const wrap = (n, count) => ((n % count) + count) % count;

export function h(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value == null || value === false) continue;
    if (key === 'class') element.className = value;
    else if (key === 'onClick') element.addEventListener('click', value);
    else element.setAttribute(key, value === true ? '' : String(value));
  }
  element.append(...children.flat().filter((child) => child != null && child !== false));
  return element;
}

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#' + name);
  svg.append(use);
  return svg;
}

export function steps(host, noun, change, bounded = false) {
  const buttons = [-1, 1].map((dir) =>
    h(
      'button',
      {
        type: 'button',
        class: 'round',
        'aria-label': (dir === -1 ? 'Previous ' : 'Next ') + noun,
        onClick: () => change(dir),
      },
      icon(dir === -1 ? 'prev' : 'next')
    )
  );
  host.replaceChildren(...buttons);
  return (index, length) => {
    if (!bounded) return;
    buttons[0].disabled = index === 0;
    buttons[1].disabled = index === length - 1;
  };
}

// Roving focus keeps repeated choices down to one keyboard stop per collection.
export function choices(host, items, label, draw, choose) {
  const buttons = items.map((item, i) =>
    h(
      'button',
      { type: 'button', 'aria-label': label(item, i), onClick: () => choose(i) },
      ...draw(item, i)
    )
  );
  host.replaceChildren(...buttons);
  host.addEventListener('keydown', (event) => {
    const i = buttons.indexOf(event.target);
    if (i < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
    let next;
    if (event.key === 'ArrowLeft') next = wrap(i - 1, items.length);
    else if (event.key === 'ArrowRight') next = wrap(i + 1, items.length);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else return;
    event.preventDefault();
    choose(next);
    buttons[next].focus({ preventScroll: true });
  });
  return (i) =>
    buttons.forEach((button, j) => {
      button.setAttribute('aria-pressed', String(i === j));
      button.tabIndex = i === j ? 0 : -1;
    });
}
