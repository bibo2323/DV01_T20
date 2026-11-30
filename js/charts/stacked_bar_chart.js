// Chart 3: Remoteness comparison by First Nations status (100% stacked bar chart)
//
// Responsive: the chart is drawn in a fixed design size (one for mobile, one for desktop) and an
// SVG viewBox scales it to fit the container.

window.renderStackedBarChart = (function () {
  const MOBILE_BREAKPOINT = 550;
  let lastData = null;
  let lastMobile = null;
  let resizeTimer;

  // Re-render only when the container crosses the mobile/desktop breakpoint
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const svgEl = document.querySelector('#stackedChart');
      if (!lastData || !svgEl || !svgEl.parentElement) return;
      const nowMobile = svgEl.parentElement.clientWidth < MOBILE_BREAKPOINT;
      if (nowMobile !== lastMobile) window.renderStackedBarChart(lastData);
    }, 150);
  });

  return function (data) {
    const { G20 } = window;
    const svg = G20.clear('#stackedChart');

    // Pick the layout from the real container width, then draw in a fixed design size.
    const containerWidth = (svg.parentElement && svg.parentElement.clientWidth) || G20.size(svg)[0];
    const isMobile = containerWidth < MOBILE_BREAKPOINT;
    const width = isMobile ? 400 : 800;
    const height = isMobile ? 460 : 500;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.style.width = '100%';
    svg.style.height = 'auto';
    svg.style.display = 'block';

    lastData = data;
    lastMobile = isMobile;

    // Tooltip helper: converts SVG coordinates to screen pixels so tooltips stay on target when the chart scales
    const tip = (html, svgX, svgY) => {
      const scale = svg.getBoundingClientRect().width / width || 1;
      G20.tooltip(svg, html, svgX * scale, svgY * scale);
    };

    const yearInput = document.querySelector('#q3Year');
    const year = (yearInput && yearInput.value && !isNaN(+yearInput.value)) ? +yearInput.value : 2021;
    const yearOut = document.querySelector('#q3YearValue');
    if (yearOut) yearOut.value = year;

    const REMOTENESS_COLORS = {
      'Major Cities': '#1e293b',
      'Regional': '#2563eb',
      'Remote': '#dc2626'
    };

    const groups = ['First Nations people', 'Non-Indigenous'];
    const areas = ['Major Cities', 'Regional', 'Remote'];

    // Font sizes for each layout
    const fs = isMobile
      ? { axis: '11px', title: '12px', legend: '12px', total: '11px', pct: '13px', callout: '11px', cat: '13px', sub: '11px' }
      : { axis: '13px', title: '13px', legend: '13px', total: '13px', pct: '14px', callout: '12px', cat: '15px', sub: '13px' };

    // Margins accommodating y-axis (0-100%), legend, top totals, and bottom labels
    const margin = isMobile
      ? { left: 48, right: 56, top: 84, bottom: 62 }
      : { left: 75, right: 90, top: 58, bottom: 62 };
    const plotWidth = width - margin.left - margin.right;
    const plotHeight = height - margin.top - margin.bottom;

    // 1. Continuous 0% to 100% Y-Axis
    const yScale = d3.scaleLinear()
      .domain([0, 100])
      .range([height - margin.bottom, margin.top]);

    // Y-axis grid lines and tick labels
    const yTicks = [0, 20, 40, 60, 80, 100];
    yTicks.forEach(tickVal => {
      const yPos = yScale(tickVal);
      G20.svg('line', {
        x1: margin.left,
        x2: width - margin.right,
        y1: yPos,
        y2: yPos,
        class: 'grid-line',
        stroke: '#e2e8f0',
        'stroke-width': tickVal === 0 ? 1.5 : 1
      }, svg);

      G20.svg('text', {
        x: margin.left - (isMobile ? 8 : 12),
        y: yPos + 4,
        'text-anchor': 'end',
        class: 'y-axis-label',
        fill: '#64748b',
        'font-size': fs.axis
      }, svg).textContent = `${tickVal}%`;
    });

    // Y-axis Title (on mobile it sits above the legend row)
    G20.svg('text', {
      x: margin.left - (isMobile ? 8 : 12),
      y: isMobile ? margin.top - 64 : margin.top - 36,
      'text-anchor': 'start',
      'font-weight': 700,
      'font-size': fs.title,
      fill: '#17232e'
    }, svg).textContent = 'Share of hospitalisations (%)';

    // 2. Legend (top right on desktop, its own row on mobile)
    const legendG = G20.svg('g', { class: 'chart3-legend' }, svg);
    let legendXOffset = isMobile ? margin.left - 8 : margin.left + 220;
    const legendRectY = isMobile ? margin.top - 52 : margin.top - 46;
    areas.forEach(area => {
      const areaColor = REMOTENESS_COLORS[area];
      G20.svg('rect', {
        x: legendXOffset,
        y: legendRectY,
        width: 12,
        height: 12,
        rx: 3,
        fill: areaColor
      }, legendG);
      const textNode = G20.svg('text', {
        x: legendXOffset + 18,
        y: legendRectY + 10,
        'font-size': fs.legend,
        'font-weight': 600,
        fill: '#334155'
      }, legendG);
      textNode.textContent = area;
      legendXOffset += area.length * (isMobile ? 7 : 8) + (isMobile ? 38 : 48);
    });

    // 3. Bar Layout & Dimensions
    const barGap = isMobile ? 32 : 48;
    const barWidth = isMobile ? 100 : 130;
    const barsTotalWidth = 2 * barWidth + barGap;
    const barsStartX = margin.left + (plotWidth - barsTotalWidth) / 2;
    const barXs = [
      barsStartX,
      barsStartX + barWidth + barGap
    ];

    const barsGroup = G20.svg('g', { class: 'bars-group' }, svg);
    const labelsGroup = G20.svg('g', { class: 'labels-group' }, svg);

    // Store data for the disparity annotation
    const remoteShares = {};
    const remoteTops = {};

    groups.forEach((group, groupIndex) => {
      const barX = barXs[groupIndex];
      let accumPercent = 0;

      // Retrieve group total case count n
      const groupRows = data.filter(item =>
        +item['Calendar year'] === year && item['First Nations status'] === group);
      const totalN = groupRows.length ? G20.number(groupRows[0]['Sum(Hospitalisations) (Right)']) : 0;

      // Display total case count above each bar
      const totalNLabel = G20.svg('text', {
        x: barX + barWidth / 2,
        y: margin.top - 12,
        'text-anchor': 'middle',
        'font-size': fs.total,
        'font-weight': 700,
        fill: '#1e293b'
      }, svg);
      totalNLabel.textContent = isMobile
        ? `n = ${G20.format(totalN)}`
        : `Total cases = ${G20.format(totalN)}`;

      // Stack segments: Major Cities (bottom), Regional (middle), Remote (top)
      areas.forEach(area => {
        const areaColor = REMOTENESS_COLORS[area];
        const row = groupRows.find(item => item['ABS remoteness area'] === area);
        const shareVal = row ? G20.number(row['Percent share']) : 0;
        const casesVal = row ? G20.number(row['Sum(Hospitalisations)']) : 0;

        const segHeight = plotHeight * (shareVal / 100);
        const segY = yScale(accumPercent + shareVal);

        if (area === 'Remote') {
          remoteShares[group] = shareVal;
          remoteTops[group] = { x: barX, y: segY, h: segHeight };
        }

        // Draw segment rectangle
        const rect = G20.svg('rect', {
          x: barX,
          y: segY,
          width: barWidth,
          height: Math.max(0, segHeight),
          fill: areaColor,
          stroke: 'none',
          rx: accumPercent + shareVal >= 99.9 ? 4 : 0,
          style: 'cursor: pointer;'
        }, barsGroup);

        // Percentage label inside or beside segment (in crisp white colour)
        if (segHeight >= 20) {
          const pctLabel = G20.svg('text', {
            x: barX + barWidth / 2,
            y: segY + segHeight / 2 + 5,
            'text-anchor': 'middle',
            'font-size': fs.pct,
            'font-weight': 750,
            fill: '#ffffff',
            style: 'fill: #ffffff !important;',
            class: 'segment-pct-label',
            'pointer-events': 'none'
          }, labelsGroup);
          pctLabel.textContent = `${shareVal.toFixed(1)}%`;
        } else if (shareVal > 0) {
          // External callout with badge for thin segments (e.g. Non-Indigenous Remote at ~1.7%)
          const calloutX = barX + barWidth + 8;
          const calloutY = segY + segHeight / 2;
          const badgeW = isMobile ? 42 : 46;
          const badgeH = isMobile ? 18 : 20;

          G20.svg('line', {
            x1: barX + barWidth + 1,
            y1: calloutY,
            x2: calloutX,
            y2: calloutY,
            stroke: areaColor,
            'stroke-width': 1.5
          }, labelsGroup);

          G20.svg('rect', {
            x: calloutX,
            y: calloutY - badgeH / 2,
            width: badgeW,
            height: badgeH,
            rx: 4,
            fill: areaColor
          }, labelsGroup);

          const extLabel = G20.svg('text', {
            x: calloutX + badgeW / 2,
            y: calloutY + 4,
            'text-anchor': 'middle',
            'font-size': fs.callout,
            'font-weight': 750,
            fill: '#ffffff',
            style: 'fill: #ffffff !important;',
            class: 'segment-pct-label',
            'pointer-events': 'none'
          }, labelsGroup);
          extLabel.textContent = `${shareVal.toFixed(1)}%`;
        }

        // Hover / tap tooltip for segment
        const showTooltip = () => {
          tip(
            `<strong>${group === 'First Nations people' ? 'First Nations' : group}</strong><br>` +
            `Area: <strong>${area}</strong> (${year})<br>` +
            `Cases: <strong>${G20.format(casesVal)}</strong> out of ${G20.format(totalN)}<br>` +
            `<strong>Share: ${shareVal.toFixed(1)}%</strong>`,
            barX + barWidth / 2,
            segY + segHeight / 2
          );
        };

        rect.addEventListener('mouseenter', showTooltip);
        rect.addEventListener('click', showTooltip);
        rect.addEventListener('touchstart', showTooltip, { passive: true });
        rect.addEventListener('mouseleave', G20.hideTooltip);

        accumPercent += shareVal;
      });

      // Category label underneath bar
      const groupDisplay = group === 'First Nations people' ? 'First Nations' : group;
      const catLabel = G20.svg('text', {
        x: barX + barWidth / 2,
        y: height - margin.bottom + 26,
        'text-anchor': 'middle',
        'font-weight': 700,
        'font-size': fs.cat,
        fill: '#0f172a'
      }, svg);
      catLabel.textContent = groupDisplay;

      // Sub-label with total case count (desktop only; on mobile the "n = ..." label above the bar says the same)
      if (!isMobile) {
        const nSubLabel = G20.svg('text', {
          x: barX + barWidth / 2,
          y: height - margin.bottom + 46,
          'text-anchor': 'middle',
          'font-size': fs.sub,
          fill: '#64748b'
        }, svg);
        nSubLabel.textContent = `(${G20.format(totalN)} total cases)`;
      }
    }); // <-- this line was missing: it closes groups.forEach

    // Dynamic Insight Text
    const fnRemote = remoteShares['First Nations people'] || 0;
    const nonRemote = remoteShares['Non-Indigenous'] || 0;
    const ratio = nonRemote > 0 ? (fnRemote / nonRemote).toFixed(1) : '—';

    const insightElem = document.querySelector('#q3Insight');
    if (insightElem) {
      insightElem.innerHTML =
        `In <strong>${year}</strong>, Remote areas accounted for <strong>${G20.percent(fnRemote)}</strong> ` +
        `of First Nations road injury hospitalisations compared with just <strong>${G20.percent(nonRemote)}</strong> ` +
        `for non-Indigenous people (a <strong>${ratio}× higher share</strong>). Conversely, Major Cities represented ` +
        `<strong>${(100 - (remoteShares['Non-Indigenous'] || 0) - G20.number(data.find(r => +r['Calendar year'] === year && r['First Nations status'] === 'Non-Indigenous' && r['ABS remoteness area'] === 'Regional')?.['Percent share'])).toFixed(1)}%</strong> ` +
        `of non-Indigenous hospitalisations versus <strong>${G20.number(data.find(r => +r['Calendar year'] === year && r['First Nations status'] === 'First Nations people' && r['ABS remoteness area'] === 'Major Cities')?.['Percent share']).toFixed(1)}%</strong> for First Nations people.`;
    }
  };
})();
