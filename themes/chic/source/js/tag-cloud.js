(function () {
  const list = document.getElementById('tag-index');
  if (!list || !list.children.length) return;

  const waves = list.parentElement.querySelector('.tag-ripples');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tags = Array.from(list.children, element => ({
    element,
    link: element.querySelector('a'),
    pulse: element.querySelector('.tag-pulse')
  }));
  const byLink = new Map(tags.map(tag => [tag.link, tag]));
  const animations = new Set();
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const radius = 205;
  const hoverDelay = 125;
  let width, gap, side, insetX, insetY, rows;
  let active, pending, timer, frame, lastTime;

  // offset 尺寸不含 transform，连续切换时始终以原始换行和位置为准。
  function measure() {
    const bounds = list.getBoundingClientRect();
    const layer = waves.getBoundingClientRect();
    insetX = bounds.left - layer.left;
    insetY = bounds.top - layer.top;
    width = bounds.width;
    gap = parseFloat(getComputedStyle(list).columnGap);
    side = clamp(insetX - 10, 0, 20);
    rows = [];
    for (const tag of tags) {
      const el = tag.element;
      tag.w = el.offsetWidth;
      tag.h = el.offsetHeight;
      tag.x = el.offsetLeft + tag.w / 2;
      tag.y = el.offsetTop + tag.h / 2;
      const row = rows[rows.length - 1];
      if (!row || Math.abs(tag.y - row[0].y) > 1) rows.push([]);
      tag.row = rows.length - 1;
      rows[tag.row].push(tag);
    }
  }

  // 从中心向外排布，近处略微缩小，远处有足够空间就不移动。
  function pack(peers) {
    let span = 0;
    peers.forEach((tag, index) => {
      tag.scale = 1 - .105 * Math.exp(-index * .78);
      span += index ? gap * .69 : gap;
      tag.offset = span + tag.w * tag.scale / 2;
      span += tag.w * tag.scale;
    });
    return { peers, span };
  }

  function arrangeRow(target, halfWidth) {
    const row = rows[target.row];
    const index = row.indexOf(target);
    const left = pack(row.slice(0, index).reverse());
    const right = pack(row.slice(index + 1));
    const room = width + 2 * side - 2 * halfWidth;
    const squeeze = Math.min(1, room / Math.max(1, left.span + right.span));
    if (squeeze < .8) {
      // 窄屏长标签独占一行，避免将相邻文字压得过小。
      target.dx = clamp(target.x, halfWidth - side, width + side - halfWidth) - target.x;
      target.dy = -target.h / 2;
      const others = row.filter(tag => tag !== target);
      const total = others.reduce((sum, tag) => sum + tag.w + gap, -gap);
      let x = (width - total) / 2;
      for (const tag of others) {
        tag.scale = 1;
        tag.dx = x + tag.w / 2 - tag.x;
        tag.dy = target.h + gap;
        x += tag.w + gap;
      }
      return;
    }

    const min = halfWidth + left.span * squeeze - side;
    const max = width + side - halfWidth - right.span * squeeze;
    const center = clamp(target.x, min, max);
    target.dx = center - target.x;
    for (const [sign, group, slack] of [[-1, left, center - min], [1, right, max - center]]) {
      let edge = halfWidth;
      for (const tag of group.peers) {
        tag.scale *= squeeze;
        const half = tag.w * tag.scale / 2;
        const natural = sign * (tag.x - center);
        const limit = halfWidth + tag.offset * squeeze;
        const distance = Math.max(edge + half, clamp(natural, limit, limit + slack));
        tag.dx = sign * (distance - natural);
        edge = distance + half + gap * .69 * squeeze;
      }
    }
  }

  function arrange(target) {
    for (const tag of tags) {
      tag.dx = tag.dy = 0;
      tag.scale = 1;
    }
    if (!target) return;
    target.scale = Math.min(2, (width + 2 * side) / target.w);
    const halfWidth = target.w * target.scale / 2;
    arrangeRow(target, halfWidth);

    // 仅在水平方向重叠时向上一行或下一行传递避让距离。
    for (const sign of [-1, 1]) {
      let previous = rows[target.row];
      const extra = target.dy ? (sign < 0 ? target.h : target.h + gap) : target.h / 2;
      for (let n = 1; rows[target.row + sign * n]; n++) {
        const row = rows[target.row + sign * n];
        let shifted = false;
        for (const tag of row) {
          const edge = Math.max(0, Math.abs(tag.x - target.x - target.dx) - tag.w / 2 - halfWidth);
          const weight = Math.exp(-Math.pow(edge / (target.h * 2.35), 2));
          tag.scale = 1 - .065 * weight * Math.max(0, (4 - n) / 3);
          let distance = Math.max(0, extra - (n - 1) * gap * .84) * weight;
          for (const prev of previous) {
            const reach = (prev.w * prev.scale + tag.w * tag.scale) / 2;
            if (Math.abs(prev.x + prev.dx - tag.x) > reach + 3) continue;
            const space = prev === target ? gap : gap * .58;
            const height = (prev.h * prev.scale + tag.h * tag.scale) / 2;
            distance = Math.max(distance, sign * (prev.y + prev.dy - tag.y) + height + space);
          }
          if (distance < .05 && tag.w * (1 - tag.scale) < .05) {
            tag.scale = 1;
            continue;
          }
          tag.dy = sign * distance;
          shifted = true;
        }
        if (!shifted) break;
        previous = row;
      }
    }
  }

  // 欠阻尼回弹。快速切换时沿用上一帧的位置和速度，静止后停止刷新。
  function advance(now) {
    const dt = clamp((now - lastTime) / 1000, 0, .048);
    lastTime = now;
    let running = false;
    for (const tag of tags) {
      if (!tag.moving) continue;
      if (now < tag.start) {
        running = true;
        continue;
      }
      const omega = tag === active ? 22 : 27;
      const decay = omega * .83;
      const frequency = Math.sqrt(omega * omega - decay * decay);
      const amplitude = Math.exp(-decay * dt);
      const sin = amplitude * Math.sin(frequency * dt) / frequency;
      const cos = amplitude * Math.cos(frequency * dt);
      const { pose, velocity, element } = tag;
      let settled = true;
      for (const key of ['dx', 'dy', 'scale']) {
        const offset = pose[key] - tag[key];
        const speed = velocity[key];
        const next = offset * cos + (speed + decay * offset) * sin;
        velocity[key] = speed * cos - (decay * speed + omega * omega * offset) * sin;
        pose[key] = tag[key] + next;
        const pixels = key === 'scale' ? tag.w : 1;
        if ((Math.abs(next) + Math.abs(velocity[key]) / omega) * pixels > .033) settled = false;
      }
      if (settled) {
        Object.assign(pose, { dx: tag.dx, dy: tag.dy, scale: tag.scale });
        tag.velocity = { dx: 0, dy: 0, scale: 0 };
        tag.moving = false;
      } else {
        running = true;
      }
      if (pose.scale <= 1.03) element.classList.remove('is-releasing');
      element.style.transform = pose.dx || pose.dy || pose.scale !== 1
        ? `translate3d(${pose.dx.toFixed(2)}px, ${pose.dy.toFixed(2)}px, 0) scale(${pose.scale.toFixed(5)})`
        : '';
    }
    frame = running ? requestAnimationFrame(advance) : null;
  }

  function animate(element, frames, duration, delay, easing) {
    const animation = element.animate(frames, { duration, delay, easing });
    animations.add(animation);
    animation.onfinish = animation.oncancel = () => animations.delete(animation);
  }

  function edgeDistance(dx, dy, tag, target, fraction) {
    const w = target.w * target.scale / 2;
    const h = target.h * target.scale / 2;
    return Math.hypot(Math.max(0, Math.abs(dx) - w - tag.w * fraction),
      Math.max(0, Math.abs(dy) - h - tag.h * fraction));
  }

  function ripple(target) {
    if (!waves.animate) return;
    const x = target.x + target.dx;
    const y = target.y + target.dy;
    const w = target.w * target.scale / 2;
    const h = target.h * target.scale / 2;
    // 两层波纹从同一圆角边缘出发，后一道更轻、更近。
    const layers = [[.92, .55, 105], [.34, .28, 185]];
    layers.forEach(([reach, opacity, delay], index) => {
      const ring = waves.children[index];
      ring.setAttribute('x', insetX + x - w);
      ring.setAttribute('y', insetY + y - h);
      ring.setAttribute('width', w * 2);
      ring.setAttribute('height', h * 2);
      const size = r => `scale(${1 + r / w}, ${1 + r / h})`;
      animate(ring, [
        { transform: size(-3), opacity: 0 },
        { transform: size(5), opacity, offset: .1 },
        { transform: size(radius * reach * .55), opacity: opacity * .42, offset: .64 },
        { transform: size(radius * reach), opacity: 0 }
      ], 530, delay, 'cubic-bezier(.2,.52,.33,1)');
    });

    for (const tag of tags) {
      if (tag === target) continue;
      const dx = tag.x + tag.dx - x;
      const dy = tag.y + tag.dy - y;
      const distance = edgeDistance(dx, dy, tag, target, .42);
      if (distance > radius) continue;
      const strength = Math.pow(1 - distance / radius, 1.4);
      const delay = 75 + distance / radius * 310;
      const length = Math.max(1, Math.hypot(dx, dy));
      tag.pulse.style.setProperty('--pulse-x', (50 - 50 * dx / length) + '%');
      tag.pulse.style.setProperty('--pulse-y', (50 - 50 * dy / length) + '%');
      const push = t => `translate(${dx / length * strength * t}px, ${dy / length * strength * t}px)`;
      animate(tag.link, [
        { transform: push(0) }, { transform: push(2.4), offset: .28 },
        { transform: push(-.45), offset: .72 }, { transform: push(0) }
      ], 390, delay, 'cubic-bezier(.35,.03,.24,1)');
      animate(tag.pulse, [{ opacity: 0 }, { opacity: .66 * strength, offset: .23 },
        { opacity: 0 }], 430, delay, 'ease-out');
    }
  }

  function show(target) {
    if (active === target || reduced.matches) return;
    for (const animation of animations) animation.cancel();
    if (active) active.element.classList.add('is-releasing');
    active = target;
    arrange(target);
    const now = performance.now();
    for (const tag of tags) {
      const dx = target ? tag.x + tag.dx - target.x - target.dx : 0;
      const dy = target ? tag.y + tag.dy - target.y - target.dy : 0;
      const near = target && tag !== target && edgeDistance(dx, dy, tag, target, .5) < 24;
      tag.element.classList.toggle('is-active', tag === target);
      tag.element.classList.toggle('is-near', !!near);
      if (tag === target) tag.element.classList.remove('is-releasing');
      const pose = tag.pose;
      if (!tag.moving && tag.dx === pose.dx && tag.dy === pose.dy && tag.scale === pose.scale) continue;
      tag.start = now + (tag.moving || pose.scale > 1 ? 0 : clamp((Math.hypot(dx, dy) - 96) * .2, 0, 42));
      tag.moving = true;
    }
    if (!frame) {
      lastTime = now;
      frame = requestAnimationFrame(advance);
    }
    if (target) ripple(target);
  }

  function cancelPending() {
    clearTimeout(timer);
    pending = null;
  }

  function reset() {
    cancelPending();
    cancelAnimationFrame(frame);
    frame = null;
    active = undefined;
    for (const animation of animations) animation.cancel();
    for (const tag of tags) {
      tag.moving = false;
      tag.pose = { dx: 0, dy: 0, scale: 1 };
      tag.velocity = { dx: 0, dy: 0, scale: 0 };
      tag.element.classList.remove('is-active', 'is-near', 'is-releasing');
      tag.element.style.transform = '';
    }
    measure();
  }

  function schedule(tag, delay) {
    if (pending === tag || reduced.matches) return;
    cancelPending();
    if (tag === active) return;
    pending = tag;
    timer = setTimeout(() => {
      pending = null;
      show(tag);
    }, delay);
  }

  reset();
  // 只响应指针主动移动，标签自身的位移不会触发新一轮悬停。
  list.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || event.buttons || reduced.matches) return;
    const tag = byLink.get(event.target.closest('a'));
    schedule(tag, tag ? hoverDelay : 160);
    if (!tag || tag !== active) return;
    const rect = tag.link.getBoundingClientRect();
    tag.link.style.setProperty('--light-x', (10 + 80 * (event.clientX - rect.left) / rect.width) + '%');
    tag.link.style.setProperty('--light-y', (10 + 80 * (event.clientY - rect.top) / rect.height) + '%');
  });
  list.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'touch') schedule(undefined, 105);
  });
  // 触屏只提供按下反馈，不拦截点击或滚动。
  list.addEventListener('pointerdown', event => {
    cancelPending();
    if (event.pointerType === 'touch') show(byLink.get(event.target.closest('a')));
  });
  list.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch') schedule(undefined, 180);
  });
  list.addEventListener('focusin', event => {
    if (!event.target.matches(':focus-visible')) return;
    cancelPending();
    show(byLink.get(event.target));
  });
  list.addEventListener('focusout', event => {
    if (!list.contains(event.relatedTarget)) schedule(undefined, 0);
  });
  list.addEventListener('pointercancel', reset);
  window.addEventListener('pagehide', reset);
  window.addEventListener('scroll', () => {
    if (!list.matches(':focus-within')) schedule(undefined, 0);
  }, { passive: true });
  reduced.addEventListener('change', reset);
  if (window.ResizeObserver) new ResizeObserver(reset).observe(list);
  else window.addEventListener('resize', reset);
  if (document.fonts) document.fonts.ready.then(reset);
})();
