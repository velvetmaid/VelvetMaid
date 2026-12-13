export function archiveTags(group: HTMLElement, filter: (tag: string) => void) {
  const all = group.querySelector<HTMLButtonElement>('[data-tag]')!;
  const toggle = group.querySelector<HTMLButtonElement>('[data-tag-toggle]')!;
  let chips = [all];
  let selected = '';
  let expanded = false;
  let lastWidth = 0;

  function focusedChip() {
    const focused = document.activeElement;
    return focused instanceof HTMLButtonElement && group.contains(focused) ? focused : undefined;
  }

  function layout(focused = focusedChip()) {
    if (group.hidden) return;
    lastWidth = group.getBoundingClientRect().width;
    if (!lastWidth) return;

    const pinned = selected ? chips.find((chip) => chip.dataset.tag === selected) : undefined;
    for (const chip of chips) {
      chip.hidden = false;
      chip.style.removeProperty('max-inline-size');
      chip.setAttribute('aria-pressed', String(chip.dataset.tag === selected));
    }
    toggle.hidden = true;
    const gap = parseFloat(getComputedStyle(group).rowGap);
    const limit = all.getBoundingClientRect().height * 2 + gap + 0.5;
    const fits = () => group.getBoundingClientRect().height <= limit;

    if (fits()) {
      expanded = false;
    } else {
      toggle.hidden = false;
      if (expanded) {
        toggle.textContent = 'Show less';
        toggle.removeAttribute('aria-label');
      } else {
        // Reserve space for All, the active tag, and the disclosure before filling the rows.
        const optional = chips.slice(1).filter((chip) => chip !== pinned);
        optional.forEach((chip) => { chip.hidden = true; });
        const showCount = (count: number) => { toggle.textContent = `+${count} more`; };
        let hidden = optional.length;
        showCount(hidden);
        if (pinned && !fits()) {
          const reserve = toggle.getBoundingClientRect().width + gap;
          pinned.style.maxInlineSize = `calc(100% - ${reserve}px)`;
        }
        for (const chip of optional) {
          chip.hidden = false;
          showCount(hidden - 1);
          if (!fits()) {
            chip.hidden = true;
            showCount(hidden);
            break;
          }
          hidden--;
        }
        toggle.hidden = hidden === 0;
        toggle.setAttribute('aria-label', `Show ${hidden} more tags`);
      }
    }
    toggle.setAttribute('aria-expanded', String(expanded));

    if (focused) {
      const visible = group.contains(focused) && !focused.hidden;
      const next = visible ? focused : (!toggle.hidden ? toggle : pinned ?? all);
      if (next !== document.activeElement) next.focus({ preventScroll: true });
    }
  }

  group.addEventListener('click', ({ target }) => {
    if (!(target instanceof HTMLButtonElement)) return;
    if (target === toggle) {
      expanded = !expanded;
      layout();
      return;
    }
    const tag = target.dataset.tag;
    if (tag === undefined || tag === selected) return;
    selected = tag;
    layout();
    filter(tag);
  });

  group.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const focused = focusedChip();
    if (!focused) return;
    const visible = [...chips, toggle].filter((chip) => !chip.hidden);
    const index = visible.indexOf(focused);
    const destination = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: visible.length - 1 };
    event.preventDefault();
    visible[destination[event.key as keyof typeof destination]]?.focus();
  });

  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width !== lastWidth) layout();
  }).observe(group);
  void document.fonts.ready.then(() => layout());

  return (entryTags: string[][]) => {
    const counts = new Map<string, number>();
    for (const tags of entryTags) {
      for (const tag of new Set(tags)) {
        if (tag.trim()) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    const tags = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b));
    if (tags.length === chips.length - 1 && tags.every((tag, index) => chips[index + 1].dataset.tag === tag)) {
      return selected;
    }

    const focused = focusedChip();
    if (!counts.has(selected)) selected = '';
    const existing = new Map(chips.map((chip) => [chip.dataset.tag, chip]));
    chips = [all, ...tags.map((tag) => {
      const previous = existing.get(tag);
      if (previous) return previous;
      const chip = all.cloneNode() as HTMLButtonElement;
      chip.dataset.tag = tag;
      chip.textContent = tag;
      chip.title = tag;
      return chip;
    })];
    group.replaceChildren(...chips, toggle);
    group.hidden = !tags.length;
    layout(focused);
    return selected;
  };
}
