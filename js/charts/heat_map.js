// Draw age-group shares by year and allow filtering by sex
window.renderAgeShareHeatmap = (function () {
  let cachedData = null;

  return function (data) {
    const { G20 } = window;
    cachedData = data || cachedData;
    if (!cachedData) return;

    const selectedSex = document.querySelector('#q5Sex').value;
    const visibleYears = G20.YEARS;
    const svg = G20.clear('#heatmapChart');
    // Fixed design size; the viewBox scales it to fit the container
    // Phones get a narrower design so the cell labels stay readable when scaled down
    const containerWidth = (svg.parentElement && svg.parentElement.clientWidth) || 900;
    const isMobile = containerWidth < 550;
    const width = isMobile ? 400 : 900;
    const height = isMobile ? 470 : 520;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.style.width = '100%';
    svg.style.height = 'auto';
    svg.style.display = 'block';
    const margin = isMobile
      ? { left: 62, right: 4, top: 14, bottom: 116 }
      : { left: 66, right: 22, top: 56, bottom: 110 };
    // Phone-only text sizes (desktop keeps the sizes from main.css)
    const mobileFont = px => (isMobile ? `${px}px` : null);
    const yearIndexes = new Map(G20.YEARS.map((year, index) => [year, index]));
    const ageIndexes = new Map(G20.AGE_ORDER.map((age, index) => [age, index]));

    // Build counts and shares for a given sex filter
    const buildCounts = sex => {
      const grid = G20.YEARS.map(() => G20.AGE_ORDER.map(() => 0));
      cachedData.forEach(row => {
        if (row.Sex !== 'Male' && row.Sex !== 'Female') return;
        if (sex !== 'All' && row.Sex !== sex) return;
        const yearIndex = yearIndexes.get(Number(row['Calendar year']));
        const ageIndex = ageIndexes.get(row['Age group']);
        if (yearIndex === undefined || ageIndex === undefined) return;
        grid[yearIndex][ageIndex] += G20.number(row['Sum(Hospitalisations)']);
      });
      return grid;
    };
    const buildShares = grid => grid.map(yearCounts => {
      const total = yearCounts.reduce((sum, count) => sum + count, 0);
      return yearCounts.map(count => total ? count / total * 100 : 0);
    });

    const counts = buildCounts(selectedSex);
    const shares = buildShares(counts);

    // Derive the colour domain from all sex filters so it stays fixed when the filter changes
    const allShares = ['All', 'Male', 'Female'].flatMap(sex => buildShares(buildCounts(sex)).flat());
    const domainMin = Math.floor(Math.min(...allShares));
    const domainMax = Math.max(domainMin + 2, Math.ceil(Math.max(...allShares)));
    const formatTick = value => `${Number.isInteger(value) ? value : value.toFixed(1)}%`;

    // Size the cells
    const cellWidth = (width - margin.left - margin.right) / G20.AGE_ORDER.length;
    const plotHeight = height - margin.top - margin.bottom;
    const cellHeight = Math.min(isMobile ? 31 : 36, plotHeight / visibleYears.length);
    const plotTop = margin.top + (plotHeight - cellHeight * visibleYears.length) / 2;
    const color = d3.scaleSequential(d3.interpolateViridis).domain([domainMin, domainMax]);

    // Add axis labels and prepare the hover outline
    const xTitle = G20.svg('text', {
      x: margin.left + (width - margin.left - margin.right) / 2,
      y: height - margin.bottom + 37,
      'text-anchor': 'middle',
      class: 'heatmap-axis-title'
    }, svg);
    xTitle.textContent = 'Age group';
    xTitle.style.fontSize = mobileFont(14);
    const yMidpoint = plotTop + cellHeight * visibleYears.length / 2;
    const yTitleX = isMobile ? 10 : 16;
    const yTitle = G20.svg('text', {
      x: yTitleX,
      y: yMidpoint,
      transform: `rotate(-90 ${yTitleX} ${yMidpoint})`,
      'text-anchor': 'middle',
      class: 'heatmap-axis-title'
    }, svg);
    yTitle.textContent = 'Year';
    yTitle.style.fontSize = mobileFont(14);

    const highlight = G20.svg('rect', {
      fill: 'none',
      stroke: '#17333a',
      'stroke-width': 3,
      'pointer-events': 'none',
      'aria-hidden': 'true',
      class: 'heatmap-cell-highlight',
      style: 'display: none'
    }, svg);

    // Show age groups below the heat map
    G20.AGE_ORDER.forEach((age, ageIndex) => {
      const label = G20.svg('text', {
        x: margin.left + (ageIndex + 0.5) * cellWidth,
        y: height - margin.bottom + (isMobile ? 17 : 14),
        'text-anchor': 'middle',
        class: 'heatmap-axis-label'
      }, svg);
      label.textContent = age;
      label.style.fontSize = isMobile ? '13px' : `${Math.min(12, Math.max(8, cellWidth * 0.3))}px`;
    });

    // Put 2011 at the bottom and 2021 at the top
    visibleYears.forEach((year, visibleIndex) => {
      const yearIndex = yearIndexes.get(year);
      const y = plotTop + (visibleYears.length - 1 - visibleIndex) * cellHeight;
      const yearLabel = G20.svg('text', {
        x: margin.left - 10,
        y: y + cellHeight / 2 + 4,
        'text-anchor': 'end',
        class: 'heatmap-axis-label'
      }, svg);
      yearLabel.textContent = year;
      yearLabel.style.fontSize = mobileFont(13);

      G20.AGE_ORDER.forEach((age, ageIndex) => {
        const share = shares[yearIndex][ageIndex];
        const value = Math.max(domainMin, Math.min(domainMax, share));
        const cellX = margin.left + ageIndex * cellWidth;
        const cellY = y;
        const cellColor = color(value);
        const cell = G20.svg('rect', {
          x: cellX,
          y: cellY,
          width: cellWidth,
          height: cellHeight,
          fill: cellColor,
          stroke: '#ffffff',
          'stroke-width': 1,
          class: 'heatmap-cell',
          'aria-label': `${year}, age ${age}: ${G20.percent(share)}, ${G20.format(counts[yearIndex][ageIndex])} hospitalisations`
        }, svg);

        const label = G20.svg('text', {
          x: cellX + cellWidth / 2,
          y: cellY + cellHeight / 2 + 4,
          'text-anchor': 'middle',
          'pointer-events': 'none',
          class: 'heatmap-cell-label'
        }, svg);
        // Phones drop the "%" sign (the legend says the values are %) so a larger font fits
        label.textContent = isMobile ? share.toFixed(1) : G20.percent(share);
        label.style.fontSize = isMobile ? '14px' : `${Math.min(12, Math.max(8, cellWidth * 0.3))}px`;

        // Show the count and share when a cell is hovered
        const showCellDetails = () => {
          highlight.setAttribute('x', cellX);
          highlight.setAttribute('y', cellY);
          highlight.setAttribute('width', cellWidth);
          highlight.setAttribute('height', cellHeight);
          svg.appendChild(highlight);
          highlight.style.display = '';
          G20.tooltip(
            svg,
            `<strong>${year} · Age ${age}</strong><br>` +
            `Share: <strong>${G20.percent(share)}</strong><br>` +
            `Hospitalisations: <strong>${G20.format(counts[yearIndex][ageIndex])}</strong>`,
            cellX + cellWidth / 2,
            cellY + cellHeight / 2
          );
        };
        const hideCellDetails = () => {
          highlight.style.display = 'none';
          G20.hideTooltip();
        };
        cell.addEventListener('mouseenter', showCellDetails);
        cell.addEventListener('mouseleave', hideCellDetails);
      });
    });

    // Add colour stops so the legend matches the heat map
    const legendWidth = Math.min(220, width - margin.left - margin.right);
    const legendX = (width - legendWidth) / 2;
    const legendY = height - 44;
    const defs = G20.svg('defs', {}, svg);
    const gradient = G20.svg('linearGradient', {
      id: 'q5HeatmapScale',
      x1: '0%',
      x2: '100%',
      y1: '0%',
      y2: '0%'
    }, defs);
    [0, 0.2, 0.4, 0.6, 0.8, 1].forEach(position => G20.svg('stop', {
      offset: `${position * 100}%`,
      'stop-color': color(domainMin + position * (domainMax - domainMin))
    }, gradient));
    G20.svg('rect', {
      x: legendX,
      y: legendY,
      width: legendWidth,
      height: 10,
      rx: 4,
      fill: 'url(#q5HeatmapScale)'
    }, svg);
    const legendTitle = G20.svg('text', {
      x: width / 2,
      y: legendY - 7,
      'text-anchor': 'middle',
      class: 'heatmap-legend-label'
    }, svg);
    legendTitle.textContent = isMobile
      ? 'Share of hospitalisations (%)'
      : 'Share of hospitalisations (continuous scale: dark purple = lower, yellow = higher)';
    legendTitle.style.fontSize = mobileFont(13);

    // Low / high end labels beside the bar
    [
      { text: 'Lower', x: legendX - 8, anchor: 'end' },
      { text: 'Higher', x: legendX + legendWidth + 8, anchor: 'start' }
    ].forEach(end => {
      const endLabel = G20.svg('text', {
        x: end.x,
        y: legendY + 9,
        'text-anchor': end.anchor,
        class: 'heatmap-legend-label'
      }, svg);
      endLabel.textContent = end.text;
      endLabel.style.fontSize = mobileFont(13);
    });

    // Five value ticks along the bar
    (isMobile ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).forEach(position => {
      const tickX = legendX + position * legendWidth;
      G20.svg('line', {
        x1: tickX, x2: tickX,
        y1: legendY + 10, y2: legendY + 15,
        stroke: '#17333a',
        'stroke-width': 1
      }, svg);
      const tickLabel = G20.svg('text', {
        x: tickX,
        y: legendY + 27,
        'text-anchor': position === 0 ? 'start' : position === 1 ? 'end' : 'middle',
        class: 'heatmap-legend-label'
      }, svg);
      tickLabel.textContent = formatTick(domainMin + position * (domainMax - domainMin));
      tickLabel.style.fontSize = mobileFont(12);
    });

    // Describe the chart for screen readers
    svg.setAttribute('aria-label',
      `Heat map of ${selectedSex === 'All' ? 'all-sex' : selectedSex.toLowerCase()} hospitalisation shares by age group and year from ${visibleYears[0]} to ${visibleYears[visibleYears.length - 1]}, with a continuous colour scale from ${domainMin} to ${domainMax} percent, where brighter cells mean a higher share`);

    // Find the top age group each year and combine matching years
    const leaderRuns = [];
    visibleYears.forEach(year => {
      const yearIndex = yearIndexes.get(year);
      const yearShares = shares[yearIndex];
      const age = G20.AGE_ORDER[yearShares.indexOf(Math.max(...yearShares))];
      const previousRun = leaderRuns[leaderRuns.length - 1];
      if (previousRun && previousRun.age === age && previousRun.end === year - 1) {
        previousRun.end = year;
      } else {
        leaderRuns.push({ age, start: year, end: year });
      }
    });

    const leaderNote = leaderRuns.length === 1
      ? `The ${leaderRuns[0].age} age group had the highest share every year from ` +
        `${leaderRuns[0].start} through ${leaderRuns[0].end}.`
      : `The highest share belonged to ${leaderRuns.map(run =>
        `${run.age} in ${run.start === run.end ? run.start : `${run.start}-${run.end}`}`
      ).join('; ')}.`;
    const sexNote = selectedSex === 'All'
      ? 'Male and female counts are combined before calculating each yearly share.'
      : `Each percentage is ${selectedSex.toLowerCase()} hospitalisations for the age group ` +
        `divided by total ${selectedSex.toLowerCase()} hospitalisations that year.`;
    document.querySelector('#q5Insight').textContent =
      `${sexNote} ${leaderNote} Colours form a continuous scale from ${domainMin}% to ${domainMax}%: brighter means a higher share.`;
  };
})();
