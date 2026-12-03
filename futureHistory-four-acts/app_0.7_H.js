// The Last Day of AI, drawn after Alfred H. Barr, Jr.'s 1936 chart.
// A real prologue (2015–2026) is shared by every history; from 2027 the futures are simulated by the game's engine.
// Each history is laid out at the years it actually happened, so its path always runs down the sheet in time order;
// earlier histories stay behind as faint traces. Reads window.storyData (story-data.js).
(function () {
  "use strict";

  var SVG_NAMESPACE = "http://www.w3.org/2000/svg";
  var WORLD_WIDTH = 3000;
  var FIELD_LEFT = 110;
  var FIELD_RIGHT = 2890;
  var PAPER_COLOR = "#d9d2c2";
  var INK_COLOR = "#1b1a17";
  var RED_COLOR = "#c42f26";
  var SUB_COLOR = "#3d3a33";
  var FONT_FAMILY = "Jost, Futura, 'Century Gothic', sans-serif";
  var DISPLAY_FAMILY = "Oswald, 'Arial Narrow', sans-serif";
  // Type hierarchy, in sheet pixels. 1: chapter, cursor; 2: milestone, ending; 3: event, regime; 4: forecast, technology; 5: marks.
  var TYPE = {
    now: 64, cursor: 46, chapter: 36, decade: 30, fiveYear: 20, year: 14, decision: 17,
    milestone: 30, ending: 28, event: 21, forecast: 17, regime: 16, divergence: 19, tech: 13, mark: 13, when: 12, newTag: 12, note: 13,
  };
  var TECH_LINE_PIXELS = 15;
  var EVENT_LINES = { milestone: 31, forecast: 19, other: 22 };
  var TECH_ABOVE_EVENT_PIXELS = 76;
  var TECH_ABOVE_TECH_PIXELS = 110;
  var MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  var story = window.storyData;
  var prologue = story.prologue;
  var stageElement = document.getElementById("stage");
  var nodeById = {};
  story.nodes.forEach(function (node) { nodeById[node.id] = node; });
  function baseId(nodeId) { return nodeId.split("@")[0]; }
  function unionNode(nodeId) { return nodeById[baseId(nodeId)]; }
  function edgeKindOf(fromId, toId) {
    if (fromId.indexOf("decision_") === 0) return "decision";
    if (fromId.indexOf("tech_") === 0 && toId.indexOf("tech_") === 0) return "lineage";
    return "activates";
  }
  var prologueNodeById = {};
  prologue.techs.forEach(function (tech) { prologueNodeById[tech.id] = tech; });
  prologue.events.forEach(function (prologueEvent) { prologueNodeById[prologueEvent.id] = prologueEvent; });
  var lineageEdges = story.edges.filter(function (edge) { return edge.kind === "lineage"; });
  // How many histories each node appears in (node.uses counts every firing, so it can exceed the number of histories).
  var historiesWith = {};
  var endingTotals = {};
  story.iterations.forEach(function (iteration) {
    var seenInHistory = {};
    (iteration.startingTechs || []).concat(iteration.steps).forEach(function (step) {
      var nodeId = baseId(step.nodeId);
      if (seenInHistory[nodeId]) return;
      seenInHistory[nodeId] = true;
      historiesWith[nodeId] = (historiesWith[nodeId] || 0) + 1;
    });
    endingTotals[iteration.ending] = (endingTotals[iteration.ending] || 0) + 1;
  });
  // Four acts (the default) or the full replay of every history (?mode=full).
  var actsMode = new URLSearchParams(location.search).get("mode") !== "full";

  // ── Time scale: the real past is spread wider (many events a year), then a strip for the game's starting
  //    conditions, then the simulated future from 2027 at its own scale. ─────────────────────────────────
  var PROLOGUE_FIRST_YEAR = 2015;
  var FUTURE_START_YEAR = prologue.futureStartYear;
  var PROLOGUE_PIXELS_PER_YEAR = 70;
  var FUTURE_PIXELS_PER_YEAR = 72;
  var TOP_PIXELS = 330;
  var PROLOGUE_BOTTOM_PIXELS = TOP_PIXELS + (FUTURE_START_YEAR - PROLOGUE_FIRST_YEAR) * PROLOGUE_PIXELS_PER_YEAR;
  // The strip holds technologies the game gives actors at the start that are not part of the real past,
  // stacked by how they build on each other within a history.
  var deepestStartingChain = 0;
  story.iterations.forEach(function (iteration) {
    var heldIds = {};
    var heldEdges = [];
    (iteration.startingTechs || []).forEach(function (step) {
      heldIds[step.nodeId] = true;
      (step.edges || []).forEach(function (edgeId) { var parts = edgeId.split(">"); heldEdges.push({ from: parts[0], to: parts[1] }); });
    });
    var depthMemo = {};
    function chainDepth(techId) {
      if (depthMemo[techId] !== undefined) return depthMemo[techId];
      depthMemo[techId] = 0;
      var deepest = 0;
      heldEdges.forEach(function (edge) { if (edge.from === techId && heldIds[edge.to]) deepest = Math.max(deepest, 1 + chainDepth(edge.to)); });
      depthMemo[techId] = deepest;
      return deepest;
    }
    Object.keys(heldIds).forEach(function (techId) { deepestStartingChain = Math.max(deepestStartingChain, chainDepth(techId)); });
  });
  var STARTING_BAND_PIXELS = 110 + deepestStartingChain * TECH_ABOVE_TECH_PIXELS + 40;
  var FUTURE_TOP_PIXELS = PROLOGUE_BOTTOM_PIXELS + STARTING_BAND_PIXELS;
  function yearToPixels(year) {
    if (year < FUTURE_START_YEAR) return TOP_PIXELS + (year - PROLOGUE_FIRST_YEAR) * PROLOGUE_PIXELS_PER_YEAR;
    return FUTURE_TOP_PIXELS + (year - FUTURE_START_YEAR) * FUTURE_PIXELS_PER_YEAR;
  }
  var FORK_PIXELS = yearToPixels(story.forkYear);
  var ENDING_ROW_PIXELS = yearToPixels(2089);
  var BAND_TOP_PIXELS = ENDING_ROW_PIXELS + 130;
  var WORLD_HEIGHT = BAND_TOP_PIXELS + 190;
  function embeddedX(node) { return 150 + node.embedX * (WORLD_WIDTH - 300); }
  function monthYearText(fractionalYear) {
    var wholeYear = Math.floor(fractionalYear);
    var monthIndex = Math.min(11, Math.floor((fractionalYear - wholeYear) * 12 + 0.0001));
    return MONTH_NAMES[monthIndex] + " " + wholeYear;
  }

  function createSvgElement(tagName, attributes, parentElement) {
    var element = document.createElementNS(SVG_NAMESPACE, tagName);
    Object.keys(attributes || {}).forEach(function (attributeName) { element.setAttribute(attributeName, attributes[attributeName]); });
    if (parentElement) parentElement.appendChild(element);
    return element;
  }
  function addText(parentElement, content, attributes, withHalo) {
    var textElement = createSvgElement("text", attributes, parentElement);
    textElement.textContent = content;
    if (withHalo) {
      textElement.setAttribute("stroke", PAPER_COLOR);
      textElement.setAttribute("stroke-width", "4");
      textElement.setAttribute("stroke-linejoin", "round");
      textElement.setAttribute("paint-order", "stroke");
    }
    return textElement;
  }
  function titleCase(text) { return text.toLowerCase().replace(/(^|\s)\S/g, function (letter) { return letter.toUpperCase(); }); }
  function plainLabel(node) { return node.label.replace("\n", " "); }

  // ── Paper, axes, band ────────────────────────────────────────────────────
  function paperGrainDataUrl() {
    var tileCanvas = document.createElement("canvas");
    tileCanvas.width = 220; tileCanvas.height = 220;
    var context = tileCanvas.getContext("2d");
    var imageData = context.createImageData(220, 220);
    var seedValue = 12345;
    for (var pixelIndex = 0; pixelIndex < imageData.data.length; pixelIndex += 4) {
      seedValue = (seedValue * 1103515245 + 12345) & 0x7fffffff;
      var shade = seedValue % 255;
      imageData.data[pixelIndex] = 90; imageData.data[pixelIndex + 1] = 76; imageData.data[pixelIndex + 2] = 52;
      imageData.data[pixelIndex + 3] = shade < 120 ? Math.round(shade / 9) : 0;
    }
    context.putImageData(imageData, 0, 0);
    return tileCanvas.toDataURL("image/png");
  }
  function drawPaper(layers) {
    var definitions = createSvgElement("defs", {}, stageElement);
    var grainPattern = createSvgElement("pattern", { id: "grain", width: "220", height: "220", patternUnits: "userSpaceOnUse" }, definitions);
    createSvgElement("image", { href: paperGrainDataUrl(), width: "220", height: "220" }, grainPattern);
    [["arrow-ink", INK_COLOR], ["arrow-red", RED_COLOR]].forEach(function (markerSpec) {
      var marker = createSvgElement("marker", { id: markerSpec[0], viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "8", markerHeight: "8", orient: "auto-start-reverse", markerUnits: "userSpaceOnUse" }, definitions);
      createSvgElement("path", { d: "M0 1.2 L10 5 L0 8.8 Z", fill: markerSpec[1] }, marker);
    });
    var openMarker = createSvgElement("marker", { id: "arrow-open", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "9", markerHeight: "9", orient: "auto-start-reverse", markerUnits: "userSpaceOnUse" }, definitions);
    createSvgElement("path", { d: "M0.5 0.8 L9.5 5 L0.5 9.2", fill: "none", stroke: INK_COLOR, "stroke-width": "1.4", "stroke-linejoin": "miter" }, openMarker);
    createSvgElement("rect", { x: -4000, y: -4000, width: WORLD_WIDTH + 8000, height: WORLD_HEIGHT + 8000, fill: PAPER_COLOR }, layers.paper);
    createSvgElement("rect", { x: -4000, y: -4000, width: WORLD_WIDTH + 8000, height: WORLD_HEIGHT + 8000, fill: "url(#grain)" }, layers.paper);
  }
  var headerTopPixels = TOP_PIXELS - 150;
  function drawAxes(layers) {
    var baseAxisFont = { "text-anchor": "middle", "font-family": FONT_FAMILY, fill: "#b8463b" };
    function yearLabel(year, text) {
      // Decades lead, five-year marks follow, single years stay quiet.
      var axisFont = Object.assign({}, baseAxisFont, year % 10 === 0 ? { "font-family": DISPLAY_FAMILY, "font-size": TYPE.decade, "font-weight": "600" }
        : year % 5 === 0 || year === FUTURE_START_YEAR ? { "font-size": TYPE.fiveYear, "font-weight": "500" } : { "font-size": TYPE.year, "font-weight": "400" });
      addText(layers.yearLabels, text || String(year), Object.assign({ x: 36, y: yearToPixels(year) + (year % 10 === 0 ? 11 : 6) }, axisFont), true);
      addText(layers.yearLabels, text || String(year), Object.assign({ x: WORLD_WIDTH - 36, y: yearToPixels(year) + (year % 10 === 0 ? 11 : 6) }, axisFont), true);
    }
    for (var prologueYear = PROLOGUE_FIRST_YEAR; prologueYear < FUTURE_START_YEAR; prologueYear += 1) yearLabel(prologueYear);
    yearLabel(FUTURE_START_YEAR);
    for (var futureYear = 2030; futureYear <= 2085; futureYear += 5) yearLabel(futureYear);
    var headFont = { "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": "14", "font-weight": "400", "letter-spacing": "3", fill: "#6d6553" };
    addText(layers.yearLabels, "TECHNOLOGIES IN ARCS, EVENTS BELOW  ·  FINE ARROWS: WHAT A TECHNOLOGY BUILDS ON  ·  IN RED: WHO REACHED IT FIRST, WHERE AN EVENT FIRED", Object.assign({ x: WORLD_WIDTH / 2, y: headerTopPixels }, headFont));
    var sectionFont = { "font-family": DISPLAY_FAMILY, "font-size": TYPE.chapter, "font-weight": "600", "letter-spacing": "1.5", fill: RED_COLOR };
    addText(layers.yearLabels, "THE REAL PAST", Object.assign({ x: 90, y: headerTopPixels + 50 }, sectionFont), true);
    // The 2027 line: where the real past ends and the simulated futures begin.
    createSvgElement("line", { x1: 70, y1: PROLOGUE_BOTTOM_PIXELS - 20, x2: WORLD_WIDTH - 70, y2: PROLOGUE_BOTTOM_PIXELS - 20, stroke: RED_COLOR, "stroke-width": "1.6" }, layers.axes);
    addText(layers.yearLabels, FUTURE_START_YEAR + " · THE SIMULATED FUTURES BEGIN", Object.assign({ x: 90, y: PROLOGUE_BOTTOM_PIXELS - 32 }, sectionFont), true);
    addText(layers.yearLabels, "THE GAME'S STARTING CONDITIONS: TECHNOLOGIES HELD AT THE START", Object.assign({ x: 90, y: PROLOGUE_BOTTOM_PIXELS + 8 }, sectionFont, { "font-family": FONT_FAMILY, "font-size": TYPE.note, "font-weight": "400", "letter-spacing": "2", fill: "#8a5a50" }), true);
    createSvgElement("line", { x1: 70, y1: FORK_PIXELS - 40, x2: WORLD_WIDTH - 70, y2: FORK_PIXELS - 40, stroke: RED_COLOR, "stroke-width": "1.2", "stroke-dasharray": "2 6" }, layers.axes);
    addText(layers.yearLabels, story.forkYear + " · " + story.protagonist.name.toUpperCase() + " CHOOSES", Object.assign({ x: 90, y: FORK_PIXELS - 52 }, sectionFont), true);
    createSvgElement("line", { x1: 70, y1: ENDING_ROW_PIXELS - 60, x2: WORLD_WIDTH - 70, y2: ENDING_ROW_PIXELS - 60, stroke: INK_COLOR, "stroke-width": "1", "stroke-dasharray": "1 6" }, layers.axes);
    addText(layers.yearLabels, "ENDINGS SO FAR", Object.assign({ x: 90, y: ENDING_ROW_PIXELS - 72 }, sectionFont), true);
  }
  var bandGroup = null;
  function buildBand(layers) {
    bandGroup = createSvgElement("g", {}, layers.axes);
    createSvgElement("rect", { x: 0, y: BAND_TOP_PIXELS, width: WORLD_WIDTH, height: 190, fill: RED_COLOR }, bandGroup);
    var title = addText(bandGroup, "THE LAST DAY OF AI", { x: WORLD_WIDTH / 2, y: BAND_TOP_PIXELS + 150, "text-anchor": "middle", "font-family": "Oswald, 'Arial Narrow', sans-serif", "font-size": "156", "font-weight": "600", fill: "#e3dccb", "letter-spacing": "6" });
    if (title.getComputedTextLength() > 2700) { title.setAttribute("textLength", "2700"); title.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
  }

  // ── Node drawings, measured so brackets never touch their text ───────────
  // The actor is a red mark inside the node: who reached a technology first, or where an event fired.
  // Its type says which it is: regime (largest), actor (semibold), place (regular), forecast source (italic).
  var KEEP_CAPITALS = /^(AI|DR|EU|IBM|TSMC|UK|US|USA|IMF|MIT|NVIDIA|SMIC|BYD|ARM|BHP|ASML|LG|SK|UN)$/;
  var SPELLINGS = { OPENAI: "OpenAI", DEEPMIND: "DeepMind", TIKTOK: "TikTok", SPACEX: "SpaceX", "MCKINSEY": "McKinsey", DEEPSEEK: "DeepSeek", OF: "of", THE: "the", AND: "and" };
  function quietCase(text) {
    var cased = text.split(" ").map(function (word) {
      if (KEEP_CAPITALS.test(word)) return word;
      if (SPELLINGS[word.toUpperCase()]) return SPELLINGS[word.toUpperCase()];
      return word.toLowerCase().replace(/(^|[-(/.])[a-zà-ÿ]/g, function (letter) { return letter.toUpperCase(); });
    }).join(" ");
    return cased.charAt(0).toUpperCase() + cased.slice(1);
  }
  function markRole(node) {
    if (node.kind === "tech") return "actor";
    if (node.category === "politics") return "regime";
    if (node.category === "forecast") return "source";
    return "place";
  }
  function buildMarkText(group, baselineY, whenText, actorText, role) {
    var textElement = createSvgElement("text", { x: 0, y: baselineY, "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": TYPE.when, "font-weight": "400", fill: SUB_COLOR, "letter-spacing": "0.3", stroke: PAPER_COLOR, "stroke-width": "4", "stroke-linejoin": "round", "paint-order": "stroke" }, group);
    var whenSpan = createSvgElement("tspan", {}, textElement);
    var actorStyles = {
      regime: { "font-size": TYPE.regime, "font-weight": "600", "letter-spacing": "0.8" },
      actor: { "font-size": TYPE.mark, "font-weight": "600", "letter-spacing": "0.2" },
      place: { "font-size": TYPE.mark, "font-weight": "400", "letter-spacing": "0.2" },
      source: { "font-size": TYPE.mark, "font-weight": "400", "font-style": "italic", "letter-spacing": "0.2" },
    };
    var actorSpan = createSvgElement("tspan", Object.assign({ fill: RED_COLOR }, actorStyles[role]), textElement);
    whenSpan.textContent = whenText + (actorText ? " · " : "");
    actorSpan.textContent = actorText ? (role === "regime" ? actorText : quietCase(actorText)) : "";
    return textElement;
  }
  // Draws one node with its mark into nodeLayer (its paper backing into backingLayer); returns the drawing and its extents.
  function buildNodeDrawing(node, mark, nodeLayer, backingLayer) {
    var group = createSvgElement("g", { "class": "node", "data-id": node.id }, nodeLayer);
    var extents;
    var labelLines = node.label.split("\n");
    if (node.kind === "tech") {
      var widestLabel = 0;
      labelLines.forEach(function (lineText, lineIndex) {
        var lineElement = addText(group, lineText, { x: 0, y: lineIndex * TECH_LINE_PIXELS, "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": TYPE.tech, "font-weight": "500", "letter-spacing": "0.8", fill: INK_COLOR }, true);
        widestLabel = Math.max(widestLabel, lineElement.getComputedTextLength());
      });
      var lastBaseline = (labelLines.length - 1) * TECH_LINE_PIXELS;
      var rimY = lastBaseline + 6;
      var markElement = buildMarkText(group, rimY + 14, mark.when, mark.actor, markRole(node));
      var halfMark = markElement.getComputedTextLength() / 2;
      var bowlHalfWidth = Math.max(widestLabel / 2 + 10, halfMark * 1.55 + 8);
      var markRatio = halfMark / bowlHalfWidth;
      var bowlDepth = Math.max(20, 16.5 / (1 - markRatio * markRatio));
      var bowl = createSvgElement("path", { d: "M" + (-bowlHalfWidth) + " " + rimY + " Q0 " + (rimY + 2 * bowlDepth) + " " + bowlHalfWidth + " " + rimY, fill: "none", stroke: INK_COLOR, "stroke-width": "1.5" });
      group.insertBefore(bowl, group.firstChild);
      extents = { left: -bowlHalfWidth, right: bowlHalfWidth, top: -15, bottom: rimY + bowlDepth, inY: -16, outY: rimY + bowlDepth };
    } else if (node.kind === "decision") {
      var boxText = addText(group, node.label, { x: 0, y: 6, "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": TYPE.decision, "font-weight": "600", "letter-spacing": "0.8", fill: INK_COLOR });
      var halfBox = boxText.getComputedTextLength() / 2 + 11;
      var frame = createSvgElement("rect", { x: -halfBox, y: -13, width: halfBox * 2, height: 26, fill: PAPER_COLOR, stroke: INK_COLOR, "stroke-width": "1.7" });
      group.insertBefore(frame, boxText);
      extents = { left: -halfBox, right: halfBox, top: -13, bottom: 13, inY: -13, outY: 13 };
    } else if (node.kind === "ending") {
      var widestEnding = 0;
      labelLines.forEach(function (lineText, lineIndex) {
        var endingLine = addText(group, lineText, { x: 0, y: lineIndex * 31, "text-anchor": "middle", "font-family": DISPLAY_FAMILY, "font-size": TYPE.ending, "font-weight": "600", "letter-spacing": "0.5", fill: INK_COLOR }, true);
        widestEnding = Math.max(widestEnding, endingLine.getComputedTextLength());
      });
      var endingLast = (labelLines.length - 1) * 31;
      var finaleElement = addText(group, node.finale, { x: 0, y: endingLast + 19, "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": TYPE.mark, "font-weight": "400", fill: RED_COLOR, "letter-spacing": "0.4" }, true);
      group.tallyElement = addText(group, "", { x: 0, y: endingLast + 40, "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": "16", "font-weight": "600", fill: INK_COLOR, "letter-spacing": "1" }, true);
      var halfEnding = Math.max(widestEnding, finaleElement.getComputedTextLength(), 120) / 2;
      extents = { left: -halfEnding, right: halfEnding, top: -27, bottom: endingLast + 46, inY: -28, outY: endingLast + 46 };
    } else {
      var widestEvent = 0;
      var eventLinePixels = EVENT_LINES[node.category] || EVENT_LINES.other;
      labelLines.forEach(function (lineText, lineIndex) {
        var eventStyle = { x: 0, y: lineIndex * eventLinePixels, "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": TYPE.event, "font-weight": "600", fill: INK_COLOR };
        if (node.category === "forecast") { eventStyle["font-size"] = TYPE.forecast; eventStyle["font-weight"] = "400"; eventStyle["font-style"] = "italic"; }
        if (node.category === "milestone") { eventStyle["font-family"] = DISPLAY_FAMILY; eventStyle["font-size"] = TYPE.milestone; eventStyle["letter-spacing"] = "0.5"; }
        var eventLine = addText(group, node.category === "milestone" ? lineText.toUpperCase() : lineText, eventStyle, true);
        widestEvent = Math.max(widestEvent, eventLine.getComputedTextLength());
      });
      var eventLast = (labelLines.length - 1) * eventLinePixels;
      var eventMark = buildMarkText(group, eventLast + (node.category === "politics" ? 20 : node.category === "milestone" ? 18 : 17), mark.when, mark.actor, markRole(node));
      var halfEvent = Math.max(widestEvent, eventMark.getComputedTextLength()) / 2;
      // The left side keeps room for the NEW tag, so it never runs into a neighbour.
      extents = { left: -halfEvent - 42, right: halfEvent, top: node.category === "milestone" ? -26 : -17, bottom: eventLast + 21, inY: -18, outY: eventLast + 22 };
      group.newTag = addText(group, "NEW", { x: -halfEvent - 8, y: 0, "text-anchor": "end", "font-family": FONT_FAMILY, "font-size": TYPE.newTag, "font-weight": "600", "letter-spacing": "1.5", fill: RED_COLOR }, true);
      group.newTag.style.display = "none";
    }
    // The backing hugs the words only, so arrows are covered by text and nothing else.
    var textBoxes = Array.prototype.filter.call(group.querySelectorAll("text"), function (textElement) { return textElement !== group.newTag && textElement.textContent; })
      .map(function (textElement) { return textElement.getBBox(); });
    var textExtents = {
      left: Math.min.apply(null, textBoxes.map(function (box) { return box.x; })) - 5,
      top: Math.min.apply(null, textBoxes.map(function (box) { return box.y; })) - 2,
      right: Math.max.apply(null, textBoxes.map(function (box) { return box.x + box.width; })) + 5,
      bottom: Math.max.apply(null, textBoxes.map(function (box) { return box.y + box.height; })) + 2,
    };
    if (node.kind === "decision") textExtents = { left: extents.left, right: extents.right, top: extents.top, bottom: extents.bottom };
    // Arrows end just above the paper backing, so their tips are never covered by the words.
    extents.inY = Math.min(extents.inY, textExtents.top - 3);
    extents.top = Math.min(extents.top, extents.inY);
    var backing = createSvgElement("rect", { x: textExtents.left, y: textExtents.top, width: textExtents.right - textExtents.left, height: textExtents.bottom - textExtents.top, rx: "4", fill: PAPER_COLOR }, backingLayer);
    group.backing = backing;
    return { group: group, extents: extents, textExtents: textExtents };
  }
  function positionDrawing(record) {
    var transform = "translate(" + record.x.toFixed(1) + " " + record.y.toFixed(1) + ")";
    record.group.setAttribute("transform", transform);
    record.group.backing.setAttribute("transform", transform);
  }
  function boxesOf(record) {
    record.box = { left: record.x + record.extents.left, right: record.x + record.extents.right, top: record.y + record.extents.top, bottom: record.y + record.extents.bottom };
    record.textBox = { left: record.x + record.textExtents.left, right: record.x + record.textExtents.right, top: record.y + record.textExtents.top, bottom: record.y + record.textExtents.bottom };
  }

  // Sizes depend only on the label and the mark, so they are measured once per combination.
  var measureLayer = null;
  var measuredSizes = {};
  function measuredSize(node, mark) {
    var sizeKey = node.id + "|" + mark.when + "|" + mark.actor;
    if (!measuredSizes[sizeKey]) {
      var drawing = buildNodeDrawing(node, mark, measureLayer, measureLayer);
      measuredSizes[sizeKey] = { extents: drawing.extents, textExtents: drawing.textExtents };
      measureLayer.removeChild(drawing.group);
      measureLayer.removeChild(drawing.group.backing);
    }
    return measuredSizes[sizeKey];
  }

  // ── Placement: keep the year, move sideways first ───────────────────────
  function overlapsAny(box, placedBoxes) {
    for (var boxIndex = 0; boxIndex < placedBoxes.length; boxIndex++) {
      var other = placedBoxes[boxIndex];
      if (box.left - 14 < other.right && other.left - 14 < box.right && box.top - 10 < other.bottom && other.top - 10 < box.bottom) return true;
    }
    return false;
  }
  function placeNode(record, placedBoxes, preferredX, preferredY) {
    var extents = record.extents;
    var minimumX = FIELD_LEFT - extents.left;
    var maximumX = FIELD_RIGHT - extents.right;
    var startX = Math.min(Math.max(preferredX, minimumX), maximumX);
    for (var downStep = 0; downStep < 80; downStep++) {
      var candidateY = preferredY + downStep * 8;
      for (var sideStep = 0; sideStep < 180; sideStep++) {
        var candidateX = startX + (sideStep % 2 === 0 ? 1 : -1) * Math.ceil(sideStep / 2) * 22;
        if (candidateX < minimumX - 0.5 || candidateX > maximumX + 0.5) continue;
        var box = { left: candidateX + extents.left, right: candidateX + extents.right, top: candidateY + extents.top, bottom: candidateY + extents.bottom };
        if (!overlapsAny(box, placedBoxes)) { placedBoxes.push(box); record.x = candidateX; record.y = candidateY; boxesOf(record); return; }
      }
    }
    record.x = startX; record.y = preferredY;
    boxesOf(record);
    placedBoxes.push(record.box);
  }

  // ── Routing: a chain of vertical-tangent splines through detour points beside any words in the way ──
  function segmentPoint(fromPoint, toPoint, fanOffset, parameter) {
    var handle = Math.max(20, (toPoint.y - fromPoint.y) * 0.45);
    var firstControl = { x: fromPoint.x + fanOffset, y: fromPoint.y + handle };
    var secondControl = { x: toPoint.x, y: toPoint.y - handle };
    var inverse = 1 - parameter;
    return {
      x: inverse * inverse * inverse * fromPoint.x + 3 * inverse * inverse * parameter * firstControl.x + 3 * inverse * parameter * parameter * secondControl.x + parameter * parameter * parameter * toPoint.x,
      y: inverse * inverse * inverse * fromPoint.y + 3 * inverse * inverse * parameter * firstControl.y + 3 * inverse * parameter * parameter * secondControl.y + parameter * parameter * parameter * toPoint.y,
    };
  }
  function firstCollision(waypoints, fanOffset, obstacles) {
    for (var segmentIndex = 0; segmentIndex < waypoints.length - 1; segmentIndex++) {
      var segmentFan = segmentIndex === 0 ? fanOffset : 0;
      for (var sampleIndex = 1; sampleIndex < 28; sampleIndex++) {
        var point = segmentPoint(waypoints[segmentIndex], waypoints[segmentIndex + 1], segmentFan, sampleIndex / 28);
        for (var obstacleIndex = 0; obstacleIndex < obstacles.length; obstacleIndex++) {
          var box = obstacles[obstacleIndex];
          if (point.x > box.left - 7 && point.x < box.right + 7 && point.y > box.top - 7 && point.y < box.bottom + 7) return { segmentIndex: segmentIndex, box: box };
        }
      }
    }
    return null;
  }
  function collisionCount(waypoints, fanOffset, obstacles) {
    var hitIndexes = {};
    for (var segmentIndex = 0; segmentIndex < waypoints.length - 1; segmentIndex++) {
      for (var sampleIndex = 1; sampleIndex < 20; sampleIndex++) {
        var point = segmentPoint(waypoints[segmentIndex], waypoints[segmentIndex + 1], segmentIndex === 0 ? fanOffset : 0, sampleIndex / 20);
        for (var obstacleIndex = 0; obstacleIndex < obstacles.length; obstacleIndex++) {
          if (hitIndexes[obstacleIndex]) continue;
          var box = obstacles[obstacleIndex];
          if (point.x > box.left - 7 && point.x < box.right + 7 && point.y > box.top - 7 && point.y < box.bottom + 7) hitIndexes[obstacleIndex] = true;
        }
      }
    }
    return Object.keys(hitIndexes).length;
  }
  function routedPath(startPoint, endPoint, fanOffset, obstacles) {
    var waypoints = [startPoint, endPoint];
    for (var attempt = 0; attempt < 10; attempt++) {
      var collision = firstCollision(waypoints, fanOffset, obstacles);
      if (!collision) break;
      var fromPoint = waypoints[collision.segmentIndex];
      var toPoint = waypoints[collision.segmentIndex + 1];
      if (toPoint.y - fromPoint.y < 40) break;
      var detourY = Math.min(Math.max((collision.box.top + collision.box.bottom) / 2, fromPoint.y + 20), toPoint.y - 20);
      var leftOption = waypoints.slice(); leftOption.splice(collision.segmentIndex + 1, 0, { x: collision.box.left - 16, y: detourY });
      var rightOption = waypoints.slice(); rightOption.splice(collision.segmentIndex + 1, 0, { x: collision.box.right + 16, y: detourY });
      var middleX = (fromPoint.x + toPoint.x) / 2;
      var leftCost = collisionCount(leftOption, fanOffset, obstacles) * 1000 + Math.abs(collision.box.left - 16 - middleX);
      var rightCost = collisionCount(rightOption, fanOffset, obstacles) * 1000 + Math.abs(collision.box.right + 16 - middleX);
      waypoints = leftCost <= rightCost ? leftOption : rightOption;
    }
    var pathData = "M" + waypoints[0].x.toFixed(1) + " " + waypoints[0].y.toFixed(1);
    for (var segmentIndex = 0; segmentIndex < waypoints.length - 1; segmentIndex++) {
      var segmentStart = waypoints[segmentIndex];
      var segmentEnd = waypoints[segmentIndex + 1];
      var handle = Math.max(20, (segmentEnd.y - segmentStart.y) * 0.45);
      var segmentFan = segmentIndex === 0 ? fanOffset : 0;
      pathData += " C" + (segmentStart.x + segmentFan).toFixed(1) + " " + (segmentStart.y + handle).toFixed(1) + " " + segmentEnd.x.toFixed(1) + " " + (segmentEnd.y - handle).toFixed(1) + " " + segmentEnd.x.toFixed(1) + " " + segmentEnd.y.toFixed(1);
    }
    return pathData;
  }
  // Routes a set of edges between placed records: one exit point per source fanning apart, spread entry ports per target.
  function routeEdges(edgeList, recordOf, obstacleRecords) {
    var outgoingBySource = {};
    var incomingByTarget = {};
    edgeList.forEach(function (edge) {
      (outgoingBySource[edge.from] = outgoingBySource[edge.from] || []).push(edge);
      (incomingByTarget[edge.to] = incomingByTarget[edge.to] || []).push(edge);
    });
    var fanByEdge = {};
    Object.keys(outgoingBySource).forEach(function (sourceId) {
      var sortedOut = outgoingBySource[sourceId].slice().sort(function (first, second) { return recordOf(first.to).x - recordOf(second.to).x; });
      sortedOut.forEach(function (edge, rankIndex) { fanByEdge[edge.id] = sortedOut.length > 1 ? (rankIndex - (sortedOut.length - 1) / 2) * Math.min(14, 60 / sortedOut.length) : 0; });
    });
    var routed = [];
    Object.keys(incomingByTarget).forEach(function (targetId) {
      var targetRecord = recordOf(targetId);
      var edgesIn = incomingByTarget[targetId].slice().sort(function (first, second) { return recordOf(first.from).x - recordOf(second.from).x; });
      var portSpacing = Math.min(14, (targetRecord.box.right - targetRecord.box.left) / (edgesIn.length + 1));
      edgesIn.forEach(function (edge, portIndex) {
        var sourceRecord = recordOf(edge.from);
        var startX = sourceRecord.x;
        var startY = sourceRecord.y + sourceRecord.extents.outY;
        var endX = targetRecord.x + (portIndex - (edgesIn.length - 1) / 2) * portSpacing;
        var endY = targetRecord.y + targetRecord.extents.inY - 1;
        var corridorLeft = Math.min(startX, endX) - 420;
        var corridorRight = Math.max(startX, endX) + 420;
        var corridorTop = Math.min(startY, endY) - 20;
        var corridorBottom = Math.max(startY, endY) + 20;
        var obstacles = [];
        obstacleRecords.forEach(function (record) {
          if (record === sourceRecord || record === targetRecord) return;
          var box = record.textBox;
          if (box.right < corridorLeft || box.left > corridorRight || box.bottom < corridorTop || box.top > corridorBottom) return;
          obstacles.push(box);
        });
        var pathData;
        if (endY - startY > 20) {
          pathData = routedPath({ x: startX, y: startY }, { x: endX, y: endY }, fanByEdge[edge.id] || 0, obstacles);
        } else {
          var sideX = startX < targetRecord.x ? targetRecord.box.left - 4 : targetRecord.box.right + 4;
          var middleY = targetRecord.y + (targetRecord.extents.top + targetRecord.extents.bottom) / 2;
          var reach = Math.max(40, Math.abs(sideX - startX) * 0.35);
          pathData = "M" + startX.toFixed(1) + " " + startY.toFixed(1) + " C" + startX.toFixed(1) + " " + (startY + 46).toFixed(1) + " " + (sideX + (startX < sideX ? -reach : reach)).toFixed(1) + " " + middleY.toFixed(1) + " " + sideX.toFixed(1) + " " + middleY.toFixed(1);
        }
        routed.push({ id: edge.id, from: edge.from, to: edge.to, kind: edge.kind, pathData: pathData });
      });
    });
    return routed;
  }

  // ── The static sheet: the real past, China's five choices, the endings ───
  var layers = {};
  var staticRecords = {};
  var staticEdgeRecords = [];
  function staticNodes() {
    return Object.keys(staticRecords).map(function (nodeId) { return staticRecords[nodeId]; });
  }
  function layoutStaticSheet() {
    // The chapter titles keep their own room at the left edge, so no label is placed under them.
    var placedBoxes = [PROLOGUE_BOTTOM_PIXELS - 32, FORK_PIXELS - 52].map(function (baseline) { return { left: 80, right: 560, top: baseline - 36, bottom: baseline + 4 }; });
    function addStatic(node, mark) {
      var drawing = buildNodeDrawing(node, mark, layers.staticNodes, layers.staticBackings);
      var record = { node: node, mark: mark, group: drawing.group, extents: drawing.extents, textExtents: drawing.textExtents, isStatic: true };
      staticRecords[node.id] = record;
      return record;
    }
    story.nodes.filter(function (node) { return node.kind === "decision"; }).sort(function (first, second) { return first.order - second.order; }).forEach(function (node) {
      placeNode(addStatic(node, {}), placedBoxes, embeddedX(node), FORK_PIXELS);
    });
    story.nodes.filter(function (node) { return node.kind === "ending"; }).sort(function (first, second) { return first.order - second.order; }).forEach(function (node) {
      var record = addStatic(node, {});
      placeNode(record, placedBoxes, embeddedX(node), ENDING_ROW_PIXELS);
    });
    // Prologue x: technologies keep the embedding where the game uses them; the others sit between their neighbours.
    var prologueX = {};
    prologue.techs.forEach(function (tech) { if (tech.embedX !== null) prologueX[tech.id] = tech.embedX; });
    for (var round = 0; round < 6; round++) {
      prologue.techs.forEach(function (tech) {
        if (tech.embedX !== null) return;
        var neighbourPositions = prologue.edges.filter(function (edge) { return edge.kind === "lineage" && (edge.from === tech.id || edge.to === tech.id); })
          .map(function (edge) { return prologueX[edge.from === tech.id ? edge.to : edge.from]; }).filter(function (value) { return value !== undefined; });
        prologueX[tech.id] = neighbourPositions.length ? neighbourPositions.reduce(function (sum, value) { return sum + value; }, 0) / neighbourPositions.length : 0.5;
      });
    }
    var prologueEvents = prologue.events.slice().sort(function (first, second) { return first.year - second.year; });
    // Technologies sit above their first event and above the technologies they lead to.
    var preferredTechY = {};
    prologue.techs.forEach(function (tech) {
      var eventYs = prologueEvents.filter(function (prologueEvent) { return prologueEvent.techId === tech.id; }).map(function (prologueEvent) { return yearToPixels(prologueEvent.year); });
      preferredTechY[tech.id] = Math.min(yearToPixels(tech.year), eventYs.length ? Math.min.apply(null, eventYs) - TECH_ABOVE_EVENT_PIXELS : Infinity);
    });
    for (var constraintRound = 0; constraintRound < 6; constraintRound++) {
      prologue.edges.forEach(function (edge) {
        if (edge.kind === "lineage") preferredTechY[edge.from] = Math.min(preferredTechY[edge.from], preferredTechY[edge.to] - TECH_ABOVE_TECH_PIXELS);
      });
    }
    var highestTechY = Math.min.apply(null, Object.keys(preferredTechY).map(function (techId) { return preferredTechY[techId]; }));
    headerTopPixels = Math.min(TOP_PIXELS - 150, highestTechY - 90);
    prologueEvents.forEach(function (prologueEvent) {
      var record = addStatic(prologueEvent, { when: monthYearText(prologueEvent.year), actor: prologueEvent.place });
      placeNode(record, placedBoxes, embeddedX({ embedX: prologueX[prologueEvent.techId] }), yearToPixels(prologueEvent.year));
    });
    prologue.techs.slice().sort(function (first, second) { return preferredTechY[first.id] - preferredTechY[second.id]; }).forEach(function (tech) {
      var record = addStatic(tech, { when: String(tech.year), actor: tech.actor });
      var eventXs = prologue.events.filter(function (prologueEvent) { return prologueEvent.techId === tech.id; }).map(function (prologueEvent) { return staticRecords[prologueEvent.id].x; });
      var preferredX = eventXs.length ? eventXs.reduce(function (sum, value) { return sum + value; }, 0) / eventXs.length : embeddedX({ embedX: prologueX[tech.id] });
      placeNode(record, placedBoxes, preferredX, preferredTechY[tech.id]);
    });
    staticNodes().forEach(positionDrawing);
    staticPlacedBoxes = placedBoxes.slice();
    var routed = routeEdges(prologue.edges, function (nodeId) { return staticRecords[nodeId]; }, staticNodes());
    routed.forEach(function (routedEdge) {
      var isLineage = routedEdge.kind === "lineage";
      var element = createSvgElement("path", { d: routedEdge.pathData, fill: "none", stroke: INK_COLOR, "stroke-linecap": "round" }, isLineage ? layers.staticLineage : layers.staticEdges);
      staticEdgeRecords.push({ edge: routedEdge, element: element, length: element.getTotalLength(), isLineage: isLineage });
    });
  }
  var staticPlacedBoxes = [];

  // ── One history laid out at its own years ────────────────────────────────
  function layoutHistory(iteration) {
    var markByNode = {};
    var allSteps = (iteration.startingTechs || []).concat(iteration.steps);
    allSteps.forEach(function (step) { (step.marks || []).forEach(function (mark) { if (!markByNode[mark.nodeId]) markByNode[mark.nodeId] = mark; }); });
    var liveRecords = {};
    var eventYears = {};
    var historyEdges = [];
    var seenEdges = {};
    allSteps.forEach(function (step) {
      if (step.kind === "event" || step.kind === "ending") eventYears[step.nodeId] = step.year;
      (step.edges || []).forEach(function (edgeId) {
        if (seenEdges[edgeId]) return;
        seenEdges[edgeId] = true;
        var parts = edgeId.split(">");
        historyEdges.push({ id: edgeId, from: parts[0], to: parts[1], kind: edgeKindOf(parts[0], parts[1]) });
      });
    });
    function liveRecordFor(nodeId) {
      if (staticRecords[nodeId]) return null;
      if (liveRecords[nodeId]) return liveRecords[nodeId];
      var node = unionNode(nodeId);
      var mark = markByNode[nodeId] || { when: "", actor: "" };
      var size = measuredSize(node, mark);
      liveRecords[nodeId] = { node: node, mark: mark, extents: size.extents, textExtents: size.textExtents };
      return liveRecords[nodeId];
    }
    Object.keys(eventYears).forEach(liveRecordFor);
    allSteps.forEach(function (step) { if (step.kind === "tech") liveRecordFor(step.nodeId); });
    historyEdges.forEach(function (edge) { liveRecordFor(edge.from); liveRecordFor(edge.to); });
    function recordOf(nodeId) { return staticRecords[nodeId] || liveRecords[nodeId]; }

    var placedBoxes = staticPlacedBoxes.slice();
    // Events exactly at their year (they move sideways, never up or down, to make room).
    Object.keys(eventYears).sort(function (first, second) { return eventYears[first] - eventYears[second]; }).forEach(function (eventId) {
      placeNode(liveRecords[eventId], placedBoxes, embeddedX(unionNode(eventId)), yearToPixels(eventYears[eventId]));
    });
    // Technologies: at the year they were reached, above the first event they activate and above what they lead to.
    var liveTechIds = Object.keys(liveRecords).filter(function (nodeId) { return liveRecords[nodeId].node.kind === "tech"; });
    var preferredY = {};
    var startingDepth = {};
    function heldAtStart(techId) { return liveRecords[techId].mark.year === null || liveRecords[techId].mark.year === undefined; }
    function depthBelow(techId) {
      if (startingDepth[techId] !== undefined) return startingDepth[techId];
      startingDepth[techId] = 0;
      var deepest = 0;
      historyEdges.forEach(function (edge) { if (edge.kind === "lineage" && edge.from === techId && liveRecords[edge.to] && heldAtStart(edge.to)) deepest = Math.max(deepest, 1 + depthBelow(edge.to)); });
      startingDepth[techId] = deepest;
      return deepest;
    }
    liveTechIds.forEach(function (techId) {
      var targetYs = historyEdges.filter(function (edge) { return edge.from === techId && edge.kind === "activates"; }).map(function (edge) {
        var target = recordOf(edge.to);
        return target.y !== undefined ? target.y : ENDING_ROW_PIXELS;
      });
      var ceiling = targetYs.length ? Math.min.apply(null, targetYs) - TECH_ABOVE_EVENT_PIXELS : ENDING_ROW_PIXELS - TECH_ABOVE_EVENT_PIXELS;
      if (heldAtStart(techId)) preferredY[techId] = Math.min(ceiling, FUTURE_TOP_PIXELS - 70 - depthBelow(techId) * TECH_ABOVE_TECH_PIXELS);
      else preferredY[techId] = Math.min(ceiling, yearToPixels(liveRecords[techId].mark.year));
    });
    for (var constraintRound = 0; constraintRound < 5; constraintRound++) {
      historyEdges.forEach(function (edge) {
        if (edge.kind === "lineage" && preferredY[edge.from] !== undefined && preferredY[edge.to] !== undefined) {
          preferredY[edge.from] = Math.min(preferredY[edge.from], preferredY[edge.to] - TECH_ABOVE_TECH_PIXELS);
        }
      });
    }
    liveTechIds.forEach(function (techId) { preferredY[techId] = Math.max(preferredY[techId], PROLOGUE_BOTTOM_PIXELS + 30); });
    liveTechIds.sort(function (first, second) { return preferredY[first] - preferredY[second]; }).forEach(function (techId) {
      var targetXs = historyEdges.filter(function (edge) { return edge.from === techId && edge.kind === "activates" && liveRecords[edge.to]; }).map(function (edge) { return liveRecords[edge.to].x; });
      var preferredX = targetXs.length ? targetXs.reduce(function (sum, value) { return sum + value; }, 0) / targetXs.length : embeddedX(unionNode(techId));
      placeNode(liveRecords[techId], placedBoxes, preferredX, preferredY[techId]);
    });
    var obstacleRecords = staticNodes().concat(Object.keys(liveRecords).map(function (nodeId) { return liveRecords[nodeId]; }));
    var routed = routeEdges(historyEdges, recordOf, obstacleRecords);
    return { records: liveRecords, edges: routed };
  }

  // ── Histories: the prologue, then each simulated history with its cues ───
  var prologueSpan = null;
  var histories = [];
  var totalBeats = 0;
  var stageAspect = 0.6;
  var endingCountsBefore = [];

  function cameraOn(focusX, focusY, relatedRecords, minimumWidth) {
    var halfWidthNeeded = 0;
    var halfHeightNeeded = 0;
    relatedRecords.forEach(function (record) {
      if (!record || !record.box) return;
      if (Math.abs(record.x - focusX) > 800 || Math.abs(record.y - focusY) > 420) return;
      halfWidthNeeded = Math.max(halfWidthNeeded, Math.abs(record.box.left - focusX), Math.abs(record.box.right - focusX));
      halfHeightNeeded = Math.max(halfHeightNeeded, Math.abs(record.box.top - focusY), Math.abs(record.box.bottom - focusY));
    });
    var width = Math.max(minimumWidth, 2 * halfWidthNeeded + 220, (2 * halfHeightNeeded + 200) / stageAspect);
    width = Math.min(width, minimumWidth > 2000 ? 3300 : 1800);
    return { x: focusX - width / 2, y: focusY - width * stageAspect / 2, width: width, height: width * stageAspect };
  }

  function buildPrologueSpan() {
    var span = { isPrologue: true, start: 0, steps: [], appear: {}, cues: [] };
    span.steps.push({
      kind: "intro", start: 0, length: 1.4,
      camera: cameraOn(WORLD_WIDTH / 2, (headerTopPixels + PROLOGUE_BOTTOM_PIXELS) / 2, [], 2900),
      caption: { kicker: "The real past · " + PROLOGUE_FIRST_YEAR + "–" + (FUTURE_START_YEAR - 1), headline: "What has already happened", body: "Real technologies, when and by whom they were first made, and the familiar events they made possible.", meta: "From " + FUTURE_START_YEAR + " every history is simulated by the game's engine." },
    });
    var localBeat = 1.4;
    var shown = {};
    prologue.events.slice().sort(function (first, second) { return first.year - second.year; }).forEach(function (prologueEvent) {
      var tech = prologueNodeById[prologueEvent.techId];
      var newTechs = [];
      function revealTech(techId) {
        if (shown[techId]) return;
        prologue.edges.forEach(function (edge) { if (edge.kind === "lineage" && edge.to === techId) revealTech(edge.from); });
        shown[techId] = true;
        newTechs.push(techId);
      }
      revealTech(tech.id);
      newTechs.forEach(function (techId, techIndex) {
        span.appear[techId] = localBeat + 0.4 * techIndex / Math.max(1, newTechs.length);
        span.cues.push({ beat: localBeat + span.appear[techId] - localBeat, kind: "tech", position: staticRecords[techId].x / WORLD_WIDTH });
      });
      span.appear[prologueEvent.id] = localBeat + 0.45;
      span.cues.push({ beat: localBeat + 0.45, kind: "event", position: staticRecords[prologueEvent.id].x / WORLD_WIDTH });
      var record = staticRecords[prologueEvent.id];
      span.steps.push({
        kind: "event", nodeId: prologueEvent.id, year: Math.floor(prologueEvent.year), start: localBeat, length: 1,
        camera: cameraOn(record.x, record.y, [record, staticRecords[tech.id]], 1250),
        caption: { kicker: monthYearText(prologueEvent.year) + " · The real past", headline: plainLabel(prologueEvent), body: prologueEvent.note, meta: "Made possible by " + titleCase(plainLabel(tech)) + ", first made by " + titleCase(tech.actor) + " in " + tech.year + ". " + tech.note },
      });
      localBeat += 1;
    });
    span.length = localBeat;
    return span;
  }

  function buildHistories() {
    stageAspect = stageElement.clientHeight / Math.max(1, stageElement.clientWidth);
    prologueSpan = buildPrologueSpan();
    var runningEndings = {};
    var beat = prologueSpan.length;
    var previous = null;
    story.iterations.forEach(function (iteration, iterationIndex) {
      endingCountsBefore.push(Object.assign({}, runningEndings));
      var history = { iteration: iteration, index: iterationIndex, start: beat, steps: [], appear: {}, edgeAppear: {}, eventIds: [], layout: null, cues: [] };
      function recordOf(nodeId) { return staticRecords[nodeId] || { node: unionNode(nodeId) }; }
      var shown = {};
      var previousEventIds = previous ? previous.eventIds : [];
      var samePast = previous && previous.iteration.seed === iteration.seed;
      history.steps.push({
        kind: "intro", start: 0, length: 1.2,
        camera: cameraOn(WORLD_WIDTH / 2, FUTURE_TOP_PIXELS + 160, [], 2900),
        caption: {
          kicker: "History " + (iterationIndex + 1) + " of " + story.iterations.length + " · seed " + iteration.seed + (iteration.rerollIndex ? " · dice " + iteration.rerollIndex : ""),
          headline: samePast ? "Same past, " + (previous.iteration.policyId === iteration.policyId ? "new dice" : "a different choice") : "A new future",
          body: samePast ? "Up to " + story.forkYear + " this history repeats the last one exactly. Watch for where it turns." : "From " + FUTURE_START_YEAR + " the world unfolds differently: a new seed for the game's engine.",
          meta: previous ? "The last history ended in " + titleCase(story.endings[previous.iteration.ending].label) + "; its path stays behind as a faint trace." : "Every history leaves a trace on the sheet.",
        },
      });
      (iteration.startingTechs || []).forEach(function (startingStep, startingIndex) {
        history.appear[startingStep.nodeId] = 0.25 + 0.85 * startingIndex / Math.max(1, iteration.startingTechs.length);
        shown[startingStep.nodeId] = true;
        (startingStep.edges || []).forEach(function (edgeId) { history.edgeAppear[edgeId] = history.appear[startingStep.nodeId]; });
      });
      var localBeat = 1.2;
      var divergenceMarked = false;
      iteration.steps.forEach(function (step) {
        var stepLength = step.kind === "ending" ? 2.4 : step.kind === "decision" ? 1.3 : step.kind === "tech" ? 0.5 : 1;
        var stepEdges = step.edges || [];
        var newSources = [];
        stepEdges.forEach(function (edgeId) {
          var sourceId = edgeId.split(">")[0];
          if (!shown[sourceId] && !staticRecords[sourceId] && newSources.indexOf(sourceId) < 0) newSources.push(sourceId);
        });
        newSources.forEach(function (sourceId, sourceIndex) {
          shown[sourceId] = true;
          history.appear[sourceId] = localBeat + 0.4 * sourceIndex / Math.max(1, newSources.length);
          history.cues.push({ beat: history.start + history.appear[sourceId], kind: "tech", nodeId: sourceId });
        });
        shown[step.nodeId] = true;
        history.appear[step.nodeId] = localBeat + (step.kind === "tech" ? 0.2 : 0.45);
        stepEdges.forEach(function (edgeId) { history.edgeAppear[edgeId] = localBeat + (step.kind === "tech" ? 0.05 : 0.3); });
        var isNew = step.kind === "event" && previous && previousEventIds.indexOf(baseId(step.nodeId)) < 0;
        var isDivergence = isNew && !divergenceMarked;
        if (isDivergence) divergenceMarked = true;
        if (step.kind === "event") history.eventIds.push(baseId(step.nodeId));
        var record = recordOf(step.nodeId);
        if (step.kind === "event") history.cues.push({ beat: history.start + localBeat + 0.45, kind: "event", nodeId: step.nodeId, isNew: isNew, isDivergence: isDivergence });
        if (step.kind === "tech") history.cues.push({ beat: history.start + localBeat + 0.2, kind: "tech", nodeId: step.nodeId });
        if (step.kind === "decision") history.cues.push({ beat: history.start + localBeat + 0.45, kind: "decision" });
        if (step.kind === "ending") history.cues.push({ beat: history.start + localBeat + 0.5, kind: "ending", endingKey: record.node.endingKey });
        var caption;
        var categoryWord = { politics: " · politics", milestone: " · world milestone", forecast: " · forecast" }[record.node.category] || "";
        if (step.kind === "tech") {
          var parentNames = stepEdges.map(function (edgeId) { var parent = prologueNodeById[edgeId.split(">")[0]] || unionNode(edgeId.split(">")[0]); return parent ? titleCase(plainLabel(parent)) : ""; }).filter(Boolean);
          caption = {
            kicker: step.year + " · History " + (iterationIndex + 1) + " · technology reached",
            headline: plainLabel(record.node), body: record.node.note,
            meta: (step.holder ? "First reached by " + titleCase(step.holder) + ". " : "") + (parentNames.length ? "Builds on " + parentNames.join(", ") + "." : ""),
          };
        } else if (step.kind === "event") {
          caption = {
            kicker: step.year + " · History " + (iterationIndex + 1) + categoryWord + (isDivergence ? " · history diverges here" : isNew ? " · new in this history" : ""),
            headline: plainLabel(record.node), body: record.node.note, meta: "Fired in " + step.place + ". " + step.activation,
          };
        } else if (step.kind === "decision") {
          caption = { kicker: story.forkYear + " · History " + (iterationIndex + 1), headline: story.protagonist.name + " chooses: " + iteration.policyLabel, body: record.node.note, meta: samePast && previous.iteration.policyId !== iteration.policyId ? "Last time, " + story.protagonist.name + " chose " + previous.iteration.policyLabel.toLowerCase() + "." : "" };
        } else {
          var currentIds = history.eventIds;
          var addedCount = currentIds.filter(function (eventId) { return previousEventIds.indexOf(eventId) < 0; }).length;
          var goneNames = previousEventIds.filter(function (eventId) { return currentIds.indexOf(eventId) < 0; }).map(function (eventId) { return plainLabel(nodeById[eventId]); });
          if (goneNames.length > 8) goneNames = goneNames.slice(0, 8).concat(["and " + (goneNames.length - 8) + " more"]);
          caption = {
            kicker: step.year + " · The end of history " + (iterationIndex + 1),
            headline: titleCase(story.endings[iteration.ending].label),
            body: story.endings[iteration.ending].text,
            meta: previous ? addedCount + " new events since the last history" + (goneNames.length ? "; gone: " + goneNames.join(", ") : "") + ". Ending: " + titleCase(story.endings[previous.iteration.ending].label) + " → " + titleCase(story.endings[iteration.ending].label) + ". Your finale: " + record.node.finale + "." : "Your finale: " + record.node.finale + ".",
          };
        }
        history.steps.push({
          kind: step.kind, nodeId: step.nodeId, year: step.year, start: localBeat, length: stepLength, isNew: isNew, isDivergence: isDivergence,
          camera: null, relatedIds: stepEdges.map(function (edgeId) { return edgeId.split(">")[0]; }),
          caption: caption,
        });
        localBeat += stepLength;
      });
      history.cues.sort(function (first, second) { return first.beat - second.beat; });
      runningEndings[iteration.ending] = (runningEndings[iteration.ending] || 0) + 1;
      history.length = localBeat;
      beat += localBeat;
      histories.push(history);
      previous = history;
    });
    endingCountsBefore.push(Object.assign({}, runningEndings));
    totalBeats = beat;
  }

  // A history is laid out when it is first needed (and in the background); then its cameras, cue pitches and trace exist.
  function ensureLayout(history) {
    if (history.layout) return history;
    var layout = layoutHistory(history.iteration);
    history.layout = layout;
    function recordOf(nodeId) { return staticRecords[nodeId] || layout.records[nodeId]; }
    history.steps.forEach(function (step) {
      if (step.kind === "intro") return;
      var record = recordOf(step.nodeId);
      var relatedRecords = step.relatedIds.map(recordOf);
      step.camera = cameraOn(record.x, record.y, relatedRecords.concat([record]), step.kind === "ending" ? 1500 : step.kind === "tech" ? 1450 : 1250);
    });
    history.cues.forEach(function (cue) { if (cue.nodeId && recordOf(cue.nodeId)) cue.position = recordOf(cue.nodeId).x / WORLD_WIDTH; });
    history.steps.forEach(function (step) { if (step.kind === "ending") history.cues.forEach(function (cue) { if (cue.kind === "ending") cue.endingKey = recordOf(step.nodeId).node.endingKey; }); });
    buildTrace(history);
    return history;
  }
  var backgroundLayoutIndex = 0;
  function layOutInBackground() {
    var deadline = performance.now() + 30;
    while (backgroundLayoutIndex < histories.length && performance.now() < deadline) ensureLayout(histories[backgroundLayoutIndex++]);
    if (backgroundLayoutIndex < histories.length) setTimeout(layOutInBackground, 0);
    lastTraceCount = -1;
    if (totalBeats && !isPlaying) render(currentBeat);
  }

  // Each history's path, once it is over, stays as a faint trace: its arrows and a dot where each event fell.
  var traceElements = [];
  function buildTrace(history) {
    (function () {
      var inkPath = "";
      var redPath = "";
      history.layout.edges.forEach(function (routedEdge) { if (routedEdge.kind === "decision") redPath += routedEdge.pathData + " "; else inkPath += routedEdge.pathData + " "; });
      var dotPath = "";
      var endPath = "";
      Object.keys(history.layout.records).forEach(function (nodeId) {
        var record = history.layout.records[nodeId];
        if (record.node.kind === "ending") endPath += "M" + (record.x - 4).toFixed(1) + " " + (record.y - 30).toFixed(1) + " h8 v8 h-8 Z ";
        if (record.node.kind !== "event") return;
        dotPath += "M" + (record.x - 2.6).toFixed(1) + " " + (record.y - 5).toFixed(1) + " a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 ";
      });
      var group = createSvgElement("g", { "class": "trace" }, layers.traces);
      createSvgElement("path", { d: inkPath, fill: "none", stroke: INK_COLOR, "stroke-width": "0.6", opacity: "0.045" }, group);
      if (redPath) createSvgElement("path", { d: redPath, fill: "none", stroke: RED_COLOR, "stroke-width": "0.8", "stroke-dasharray": "6 5", opacity: "0.04" }, group);
      createSvgElement("path", { d: dotPath, fill: INK_COLOR, opacity: "0.11" }, group);
      createSvgElement("path", { d: endPath, fill: RED_COLOR, opacity: "0.35" }, group);
      group.style.display = "none";
      traceElements[history.index] = group;
    })();
  }

  // The live history and the one before it (fading out) are drawn; others exist only as traces.
  var drawnHistories = {};
  function drawHistory(history) {
    if (drawnHistories[history.index]) return drawnHistories[history.index];
    var nodeGroup = createSvgElement("g", { "class": "history-nodes" }, layers.liveNodes);
    var backingGroup = createSvgElement("g", { "class": "history-backings" }, layers.liveBackings);
    var edgeGroup = createSvgElement("g", { "class": "history-edges" }, layers.liveEdges);
    var drawn = { nodeGroup: nodeGroup, backingGroup: backingGroup, edgeGroup: edgeGroup, records: {}, edges: [] };
    Object.keys(history.layout.records).forEach(function (nodeId) {
      var layoutRecord = history.layout.records[nodeId];
      var drawing = buildNodeDrawing(layoutRecord.node, layoutRecord.mark, nodeGroup, backingGroup);
      var record = { node: layoutRecord.node, mark: layoutRecord.mark, group: drawing.group, x: layoutRecord.x, y: layoutRecord.y, extents: layoutRecord.extents };
      positionDrawing(record);
      attachHover(record.group, record.node, record.mark);
      drawn.records[nodeId] = record;
    });
    history.layout.edges.forEach(function (routedEdge) {
      var isRed = routedEdge.kind === "decision";
      var element = createSvgElement("path", { d: routedEdge.pathData, fill: "none", stroke: isRed ? RED_COLOR : INK_COLOR, "stroke-linecap": "round" }, edgeGroup);
      if (isRed) element.setAttribute("stroke-dasharray", "8 6");
      drawn.edges.push({ edge: routedEdge, element: element, length: element.getTotalLength(), isRed: isRed, isLineage: routedEdge.kind === "lineage" });
    });
    drawnHistories[history.index] = drawn;
    return drawn;
  }
  function keepDrawn(indexesToKeep) {
    Object.keys(drawnHistories).forEach(function (indexText) {
      if (indexesToKeep.indexOf(Number(indexText)) >= 0) return;
      var drawn = drawnHistories[indexText];
      [drawn.nodeGroup, drawn.backingGroup, drawn.edgeGroup].forEach(function (element) { element.parentNode.removeChild(element); });
      delete drawnHistories[indexText];
    });
  }

  // ── Rendering one moment ──────────────────────────────────────────────────
  var eventsPerSecond = 0.5;
  var overviewMode = true;
  var divergenceMark = null;
  var cursorLine = null;
  var cursorLabel = null;
  var lastCaptionKey = null;
  var lastTraceCount = -1;
  // QA: ?view=x,y,width fixes the overview camera on one region of the sheet.
  var requestedView = (function () {
    var viewText = new URLSearchParams(location.search).get("view");
    if (!viewText) return null;
    var viewNumbers = viewText.split(",").map(Number);
    return { x: viewNumbers[0], y: viewNumbers[1], width: viewNumbers[2], height: viewNumbers[2] * 0.6 };
  })();
  function easeInOut(progress) { return progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2; }
  function spanAt(beatPosition) {
    if (beatPosition < prologueSpan.length) return prologueSpan;
    var low = 0;
    var high = histories.length - 1;
    while (low < high) {
      var middle = Math.ceil((low + high) / 2);
      if (histories[middle].start <= beatPosition) low = middle; else high = middle - 1;
    }
    return histories[low];
  }
  function stepIndexAt(span, localBeat) {
    var found = 0;
    span.steps.forEach(function (step, stepIndex) { if (step.start <= localBeat) found = stepIndex; });
    return found;
  }
  function overviewCamera() {
    var width = Math.max(WORLD_WIDTH + 200, (WORLD_HEIGHT - headerTopPixels + 200) / stageAspect);
    return { x: WORLD_WIDTH / 2 - width / 2, y: headerTopPixels - 60, width: width, height: width * stageAspect };
  }
  function setCaption(key, caption) {
    if (key === lastCaptionKey) return;
    lastCaptionKey = key;
    document.getElementById("caption-kicker").textContent = caption.kicker;
    document.getElementById("caption-headline").textContent = caption.headline;
    document.getElementById("caption-body").textContent = caption.body;
    document.getElementById("caption-meta").textContent = caption.meta;
  }
  function renderTally(counts, currentEnding, historyCount) {
    var tallyElement = document.getElementById("tally");
    // An ending no history reaches is left out of the tally.
    var keys = ["silicon_ascendancy", "corporate_dominion", "time", "panopticon_peace", "butlerian_accord", "great_collapse", "ousted"].filter(function (key) { return endingTotals[key]; });
    var maximum = Math.max.apply(null, keys.map(function (key) { return counts[key] || 0; }).concat([1]));
    var html = '<div class="tally-title">Endings after ' + historyCount + " histor" + (historyCount === 1 ? "y" : "ies") + "</div>";
    keys.forEach(function (key) {
      var count = counts[key] || 0;
      html += '<div class="tally-row' + (key === currentEnding ? " current" : "") + '"><div>' + titleCase(story.endings[key].label) + '<div class="bar" style="width:' + Math.round(100 * count / maximum) + '%"></div></div><div>' + count + "</div></div>";
    });
    tallyElement.innerHTML = html;
  }
  function drawOn(edgeRecord, appearAt, localBeat, drawBeats, fadeOpacity) {
    var element = edgeRecord.element;
    var progress = appearAt === undefined ? 0 : Math.min(1, Math.max(0, (localBeat - appearAt) / drawBeats));
    if (progress <= 0 || fadeOpacity <= 0.001) { element.style.display = "none"; return; }
    element.style.display = "";
    element.setAttribute("opacity", (0.92 * fadeOpacity).toFixed(3));
    element.setAttribute("stroke-width", edgeRecord.isLineage ? "1.4" : "2.2");
    if (!edgeRecord.isRed) {
      element.setAttribute("stroke-dasharray", edgeRecord.length.toFixed(1) + " " + edgeRecord.length.toFixed(1));
      element.setAttribute("stroke-dashoffset", ((1 - progress) * edgeRecord.length).toFixed(1));
    }
    element.setAttribute("marker-end", progress >= 0.98 ? (edgeRecord.isLineage ? "url(#arrow-open)" : edgeRecord.isRed ? "url(#arrow-red)" : "url(#arrow-ink)") : "");
  }
  function setGroupOpacity(group, opacity) {
    var display = opacity <= 0.001 ? "none" : "";
    group.style.display = display;
    group.backing.style.display = display;
    group.setAttribute("opacity", opacity.toFixed(3));
    group.backing.setAttribute("opacity", opacity.toFixed(3));
  }

  function render(beatPosition) {
    if (actsMode) renderActs(beatPosition); else renderFull(beatPosition);
  }
  function renderFull(beatPosition) {
    var span = spanAt(beatPosition);
    var localBeat = beatPosition - span.start;
    var stepIndex = stepIndexAt(span, localBeat);
    var step = span.steps[stepIndex];
    var fadeBeats = Math.max(0.05, 0.45 * eventsPerSecond);
    var drawBeats = Math.max(0.08, 0.7 * eventsPerSecond);
    var isPrologue = !!span.isPrologue;
    var history = isPrologue ? null : ensureLayout(span);
    var historyIndex = isPrologue ? -1 : history.index;
    var endingReached = !isPrologue && step.kind === "ending" && localBeat >= step.start + 0.5;

    // Camera, always matching the window's shape.
    var camera;
    if (overviewMode) camera = requestedView || overviewCamera();
    else {
      var previousSpan = historyIndex > 0 ? ensureLayout(histories[historyIndex - 1]) : historyIndex === 0 ? prologueSpan : null;
      var fromCamera = stepIndex === 0 ? (previousSpan ? previousSpan.steps[previousSpan.steps.length - 1].camera : step.camera) : span.steps[stepIndex - 1].camera;
      var travelBeats = Math.min(step.length * 0.6, 1.1 * eventsPerSecond);
      var progress = easeInOut(Math.min(1, Math.max(0, (localBeat - step.start) / Math.max(0.01, travelBeats))));
      camera = {};
      ["x", "y", "width", "height"].forEach(function (keyName) { camera[keyName] = fromCamera[keyName] + (step.camera[keyName] - fromCamera[keyName]) * progress; });
    }
    var windowAspect = stageElement.clientHeight / Math.max(1, stageElement.clientWidth);
    var centreY = camera.y + camera.height / 2;
    camera = { x: camera.x, width: camera.width, height: camera.width * windowAspect, y: centreY - camera.width * windowAspect / 2 };
    camera = applyFreeView(camera);
    stageElement.setAttribute("viewBox", camera.x.toFixed(1) + " " + camera.y.toFixed(1) + " " + camera.width.toFixed(1) + " " + camera.height.toFixed(1));

    // The real past: revealed during the prologue, then always on the sheet.
    var liveSourceIds = {};
    if (history) history.layout.edges.forEach(function (routedEdge) { if (staticRecords[routedEdge.from] && history.edgeAppear[routedEdge.id] !== undefined && localBeat >= history.edgeAppear[routedEdge.id]) liveSourceIds[routedEdge.from] = true; });
    Object.keys(staticRecords).forEach(function (nodeId) {
      var record = staticRecords[nodeId];
      var kind = record.node.kind;
      var opacity;
      if (kind === "decision" || kind === "ending") {
        opacity = isPrologue && !overviewMode ? 0.25 : 0.42;
        if (history && history.appear[nodeId] !== undefined && localBeat >= history.appear[nodeId]) opacity = Math.max(opacity, Math.min(1, (localBeat - history.appear[nodeId]) / fadeBeats));
        if (kind === "ending" && endingReached && history.iteration.ending === record.node.endingKey) opacity = 1;
      } else if (isPrologue && !overviewMode) {
        var appearAt = prologueSpan.appear[nodeId];
        opacity = appearAt !== undefined && localBeat >= appearAt ? Math.min(1, (localBeat - appearAt) / fadeBeats) : 0;
      } else {
        opacity = liveSourceIds[nodeId] ? 1 : 0.8;
      }
      setGroupOpacity(record.group, opacity);
      if (record.group.tallyElement) {
        var counts = overviewMode ? endingCountsBefore[endingCountsBefore.length - 1] : isPrologue ? {} : endingCountsBefore[historyIndex];
        var endingCount = (counts[record.node.endingKey] || 0) + (!overviewMode && endingReached && history.iteration.ending === record.node.endingKey ? 1 : 0);
        record.group.tallyElement.textContent = endingCount ? "× " + endingCount : "";
      }
    });
    staticEdgeRecords.forEach(function (edgeRecord) {
      if (isPrologue && !overviewMode) drawOn(edgeRecord, prologueSpan.appear[edgeRecord.edge.to] === undefined ? undefined : prologueSpan.appear[edgeRecord.edge.to] - 0.15, localBeat, drawBeats, 1);
      else {
        edgeRecord.element.style.display = "";
        edgeRecord.element.setAttribute("opacity", "0.55");
        edgeRecord.element.setAttribute("stroke-width", edgeRecord.isLineage ? "0.9" : "1.2");
        edgeRecord.element.removeAttribute("stroke-dasharray");
        edgeRecord.element.removeAttribute("stroke-dashoffset");
        edgeRecord.element.setAttribute("marker-end", edgeRecord.isLineage ? "url(#arrow-open)" : "url(#arrow-ink)");
      }
    });

    // Traces of every history that has already been played.
    var traceCount = overviewMode ? histories.length : Math.max(0, historyIndex);
    if (traceCount !== lastTraceCount) {
      traceElements.forEach(function (traceElement, traceIndex) { if (traceElement) traceElement.style.display = traceIndex < traceCount ? "" : "none"; });
      lastTraceCount = traceCount;
    }

    // The live history in full ink; the one before fades out while the next begins.
    var keep = [];
    if (!overviewMode && history) {
      keep.push(historyIndex);
      var liveDrawn = drawHistory(history);
      Object.keys(liveDrawn.records).forEach(function (nodeId) {
        var record = liveDrawn.records[nodeId];
        var appearAt = history.appear[nodeId];
        setGroupOpacity(record.group, appearAt !== undefined && localBeat >= appearAt ? Math.min(1, (localBeat - appearAt) / fadeBeats) : 0);
        if (record.group.newTag) {
          var thisStep = null;
          history.steps.forEach(function (candidate) { if (candidate.nodeId === nodeId) thisStep = candidate; });
          record.group.newTag.style.display = thisStep && thisStep.isNew && appearAt !== undefined && localBeat >= appearAt ? "" : "none";
        }
      });
      liveDrawn.edges.forEach(function (edgeRecord) { drawOn(edgeRecord, history.edgeAppear[edgeRecord.edge.id], localBeat, drawBeats, 1); });
      if (historyIndex > 0 && localBeat < 1.2) {
        keep.push(historyIndex - 1);
        var fadingHistory = histories[historyIndex - 1];
        var fadingDrawn = drawHistory(fadingHistory);
        var fadeOpacity = Math.max(0, 1 - localBeat / 1.0);
        Object.keys(fadingDrawn.records).forEach(function (nodeId) {
          setGroupOpacity(fadingDrawn.records[nodeId].group, fadeOpacity);
          if (fadingDrawn.records[nodeId].group.newTag) fadingDrawn.records[nodeId].group.newTag.style.display = "none";
        });
        fadingDrawn.edges.forEach(function (edgeRecord) { drawOn(edgeRecord, -1, 1, 1, fadeOpacity); });
      }
    }
    keepDrawn(keep);

    // The divergence mark sits above the first event this history did not share with the last one.
    var divergenceStep = null;
    if (!overviewMode && history) history.steps.forEach(function (candidate) { if (candidate.isDivergence) divergenceStep = candidate; });
    var showDivergence = divergenceStep && history.appear[divergenceStep.nodeId] <= localBeat;
    divergenceMark.style.display = showDivergence ? "" : "none";
    if (showDivergence) {
      var divergenceRecord = drawnHistories[historyIndex].records[divergenceStep.nodeId];
      divergenceMark.setAttribute("transform", "translate(" + divergenceRecord.x.toFixed(1) + " " + (divergenceRecord.y + divergenceRecord.extents.top - 12).toFixed(1) + ")");
    }

    // The cursor runs along the year being told; on this sheet that is exactly where the event sits.
    var showCursor = !overviewMode && (step.kind === "event" || step.kind === "decision" || step.kind === "tech" || step.kind === "ending");
    cursorLine.style.display = showCursor ? "" : "none";
    cursorLabel.style.display = showCursor ? "" : "none";
    if (showCursor) {
      var cursorRecord = staticRecords[step.nodeId] || drawnHistories[historyIndex].records[step.nodeId];
      var cursorY = cursorRecord.y - 34;
      cursorLine.setAttribute("x1", 70); cursorLine.setAttribute("x2", WORLD_WIDTH - 70);
      cursorLine.setAttribute("y1", cursorY); cursorLine.setAttribute("y2", cursorY);
      cursorLabel.setAttribute("x", Math.min(WORLD_WIDTH - 80, camera.x + camera.width - 30)); cursorLabel.setAttribute("y", cursorY - 9);
      cursorLabel.textContent = String(step.year);
    }
    bandGroup.setAttribute("opacity", overviewMode ? "1" : "0");

    if (overviewMode) {
      renderTally(endingCountsBefore[endingCountsBefore.length - 1], null, histories.length);
      setCaption("overview", { kicker: "Futures charted after Alfred H. Barr, Jr., 1936", headline: "The real past, " + histories.length + " futures", body: "At the top, what has already happened: real technologies and the events they made possible. From " + FUTURE_START_YEAR + ", " + histories.length + " futures played by the game's engine, each drawn at the years it happened. Here they are all overlaid as faint traces.", meta: "Press Play to watch the past, then each future unfold in turn." });
      document.getElementById("clock").textContent = "All " + histories.length + " histories";
    } else if (isPrologue) {
      renderTally({}, null, 0);
      setCaption("prologue:" + stepIndex, step.caption);
      document.getElementById("clock").textContent = "The real past" + (step.year ? " · " + step.year : "");
    } else {
      var liveCounts = Object.assign({}, endingCountsBefore[historyIndex]);
      if (endingReached) liveCounts[history.iteration.ending] = (liveCounts[history.iteration.ending] || 0) + 1;
      renderTally(liveCounts, endingReached ? history.iteration.ending : null, historyIndex + (endingReached ? 1 : 0));
      setCaption(historyIndex + ":" + stepIndex, step.caption);
      document.getElementById("clock").textContent = "History " + (historyIndex + 1) + " / " + histories.length + (step.year ? " · " + step.year : "");
    }
  }

  function mastheadSentence() { return "The real past to " + (FUTURE_START_YEAR - 1) + ", then " + story.iterations.length + " simulated futures, each drawn at the years it happened, on one sheet after Alfred H. Barr, Jr.'s 1936 chart."; }
  function footnoteSentence() { return "Above the red " + FUTURE_START_YEAR + " line is the real past: real technologies at the year they first appeared, with who made them, and real events. Below it, every history is a full game from the simulation's engine (" + FUTURE_START_YEAR + "–2085), with " + story.protagonist.name + " as the protagonist and a policy chosen at " + story.forkYear + ". Each history's events sit at the year they happened in that history; when it ends, its path stays as a faint trace. The strip just below the line holds technologies the game gives actors at the start. The first five histories share one past and differ only in " + story.protagonist.name + "'s choice; the rest mix new seeds and re-rolled dice. The sequence loops."; }
  function controlsSentence() { return "How to watch: the four act buttons at the bottom (or the ← → keys) jump between acts, and the line under them is the timeline, one part for each act. Pace is a speed multiplier (default 1×). Drag the sheet to look around what has been drawn; scroll or pinch to zoom; double-click, F or Follow the story hands the camera back."; }

  // ── The intro: the title panel fades in and types itself, then the real past begins ──
  // Timed in beats like everything else, so it follows the pace and the scrubber.
  var TYPE_CHARS_PER_BEAT = 75;
  var introSegments = null;
  function buildIntroSegments() {
    var segments = [
      { element: "masthead-title", text: "The Last Day of AI", pauseAfter: 0.4 },
      { element: "masthead-text", text: mastheadSentence(), pauseAfter: 0.8 },
      { element: "footnote", text: footnoteSentence(), pauseAfter: 0.6 },
      { element: "controls-note", text: controlsSentence(), pauseAfter: 0 },
    ];
    var beat = 0.6;
    segments.forEach(function (segment) {
      segment.start = beat;
      segment.length = segment.text.length / TYPE_CHARS_PER_BEAT;
      beat += segment.length + segment.pauseAfter;
    });
    introSegments = { segments: segments, typedBy: beat, length: beat + 2 };
    return introSegments;
  }
  var introShowing = false;
  function renderIntro(active, introBeat) {
    var masthead = document.getElementById("masthead");
    var about = masthead.querySelector("details.about");
    if (!active) {
      if (!introShowing) return;
      introShowing = false;
      // Dock: the centred card shrinks into its place in the top-left corner (FLIP with the Web Animations API).
      var before = masthead.getBoundingClientRect();
      document.body.classList.remove("intro-playing");
      masthead.style.opacity = "";
      introSegments.segments.forEach(function (segment) {
        var element = document.getElementById(segment.element);
        element.textContent = segment.text;
        element.classList.remove("typing");
        element.style.opacity = "";
      });
      about.open = false;
      var after = masthead.getBoundingClientRect();
      if (masthead.animate && after.width > 0 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        masthead.animate([
          { transformOrigin: "top left", transform: "translate(" + (before.left - after.left).toFixed(1) + "px, " + (before.top - after.top).toFixed(1) + "px) scale(" + (before.width / after.width).toFixed(3) + ")" },
          { transformOrigin: "top left", transform: "none" },
        ], { duration: 850, easing: "cubic-bezier(0.22, 0.7, 0.2, 1)" });
      }
      return;
    }
    introShowing = true;
    document.body.classList.add("intro-playing");
    masthead.style.opacity = clampUnit(introBeat / 0.6).toFixed(2);
    // The last moments fade the long note out before it folds away.
    var noteFade = 1 - clampUnit((introBeat - (introSegments.length - 0.7)) / 0.6);
    introSegments.segments.forEach(function (segment, segmentIndex) {
      var element = document.getElementById(segment.element);
      var typedCount = Math.max(0, Math.min(segment.text.length, Math.floor((introBeat - segment.start) * TYPE_CHARS_PER_BEAT)));
      var shown = segment.text.slice(0, typedCount) || "\u200b";
      if (element.textContent !== shown) element.textContent = shown;
      var isTyping = introBeat >= segment.start && (typedCount < segment.text.length || (segmentIndex === introSegments.segments.length - 1 && introBeat < introSegments.length - 0.7));
      element.classList.toggle("typing", isTyping);
      if (segment.element === "footnote" || segment.element === "controls-note") element.style.opacity = noteFade.toFixed(2);
    });
    about.open = introBeat >= introSegments.segments[2].start - 0.3 && introBeat < introSegments.length - 0.08;
  }

  function skipIntro() {
    leaveOverview();
    setBeat(acts[0].start + acts[0].steps[1].start + 0.001);
    if (!isPlaying) play();
  }

  // ══ Four acts: where we stand · one future · five choices · the landscape ══
  // About four minutes at 1×: the real past to "now", one future told through its turning points,
  // the same past with China's five choices at 2040, then the other 110 futures accumulating as traces.
  // One beat is one second at 1×. ?mode=full keeps the original replay of every history.
  // In the four acts the Pace slider is a multiplier on each act's own tempo (one beat a second at 1×).
  var ACTS_PACE_UNIT = 1;
  // Each act's own tempo, on top of Pace: where we stand and the five choices are read closely, one future runs at 1×, the landscape fast.
  var ACT_SPEEDS = [0.7, 1, 0.7, 2];
  function rateAt(beatPosition) { return actsMode && acts.length ? eventsPerSecond * actAt(beatPosition).speed : eventsPerSecond; }
  var ACT_NAMES = ["Where we stand", "One future", "Five choices", "The landscape"];
  var ACT3_SECONDS_PER_HISTORY = 0.45;
  var BRANCH_COUNT = 5;
  var acts = [];
  var actsCues = [];
  var nowMark = null;
  var trunkSpine = null;
  var branchSpines = [];
  var landscapeSpines = [];
  var sweepClipRect = null;

  function clampUnit(value) { return Math.min(1, Math.max(0, value)); }
  function pixelsToYear(pixelY) { return FUTURE_START_YEAR + (pixelY - FUTURE_TOP_PIXELS) / FUTURE_PIXELS_PER_YEAR; }
  function stepOfKind(iteration, kind) { return iteration.steps.filter(function (step) { return step.kind === kind; })[0] || null; }
  function shareText(nodeId) {
    var count = historiesWith[baseId(nodeId)] || 0;
    var total = story.iterations.length;
    if (count >= total) return "It happens in every one of the " + total + " simulated futures.";
    if (count >= 0.9 * total) return "It happens in " + count + " of " + total + " simulated futures: nearly certain.";
    if (count <= 0.1 * total) return "It happens in only " + count + " of " + total + " simulated futures.";
    return "It happens in " + count + " of " + total + " simulated futures.";
  }
  function parentNamesOf(step) {
    return (step.edges || []).map(function (edgeId) {
      var parent = prologueNodeById[edgeId.split(">")[0]] || unionNode(edgeId.split(">")[0]);
      return parent && parent.kind === "tech" ? titleCase(plainLabel(parent)) : "";
    }).filter(Boolean);
  }
  // A camera wide enough to show a vertical span of the sheet, whatever the window's shape.
  function cameraForSpan(centreX, topY, bottomY, minimumWidth) {
    // Room at the foot for the transport bar, so the lowest row is never under it.
    var span = bottomY - topY;
    topY -= 0.03 * span;
    bottomY += 0.12 * span;
    var width = Math.max(minimumWidth, (bottomY - topY) / stageAspect);
    var height = width * stageAspect;
    return { x: centreX - width / 2, y: (topY + bottomY) / 2 - height / 2, width: width, height: height };
  }
  function blendCamera(fromCamera, toCamera, progress) {
    var blended = {};
    ["x", "y", "width", "height"].forEach(function (keyName) { blended[keyName] = fromCamera[keyName] + (toCamera[keyName] - fromCamera[keyName]) * progress; });
    return blended;
  }

  // Act 1 tells one future through its turning points: world milestones, a few published forecasts,
  // rare events, spaced at least two years apart; everything else stays on the sheet in faint ink.
  function selectKeySteps(iteration, wanted) {
    var quota = { milestone: 4, forecast: 3, politics: 2, game: 99 };
    var used = {};
    var candidates = [];
    iteration.steps.forEach(function (step, stepIndex) {
      if (step.kind !== "event") return;
      var node = unionNode(step.nodeId);
      var share = (historiesWith[node.id] || 0) / story.iterations.length;
      var score = node.category === "milestone" ? 3 : node.category === "forecast" ? 2.2 : node.category === "politics" ? 1 + (1 - share) : 1.2 + 1.4 * (1 - share);
      candidates.push({ stepIndex: stepIndex, step: step, category: node.category || "game", score: score });
    });
    candidates.sort(function (first, second) { return second.score - first.score; });
    var picked = [];
    candidates.forEach(function (candidate) {
      if (picked.length >= wanted) return;
      if ((used[candidate.category] || 0) >= (quota[candidate.category] || 99)) return;
      if (picked.some(function (other) { return Math.abs(other.step.year - candidate.step.year) < 2; })) return;
      used[candidate.category] = (used[candidate.category] || 0) + 1;
      picked.push(candidate);
    });
    var keyIndexes = picked.map(function (candidate) { return candidate.stepIndex; });
    iteration.steps.forEach(function (step, stepIndex) { if (step.kind === "decision" || step.kind === "ending") keyIndexes.push(stepIndex); });
    return keyIndexes.sort(function (first, second) { return first - second; });
  }

  // A future's spine: from "now" on the 2027 line, through the centre of gravity of its events
  // (seven years at a time), into China's decision box, on to the ending it reached.
  var SPINE_WINDOW_PIXELS = 7 * FUTURE_PIXELS_PER_YEAR;
  function eventCentroids(history, fromY, toY) {
    var records = history.layout.records;
    var events = Object.keys(records).map(function (nodeId) { return records[nodeId]; })
      .filter(function (record) { return record.node.kind === "event" && record.y >= fromY && record.y < toY; });
    var points = [];
    for (var windowTop = fromY; windowTop < toY; windowTop += SPINE_WINDOW_PIXELS) {
      var inWindow = events.filter(function (record) { return record.y >= windowTop && record.y < Math.min(toY, windowTop + SPINE_WINDOW_PIXELS); });
      if (!inWindow.length) continue;
      points.push({
        x: inWindow.reduce(function (sum, record) { return sum + record.x; }, 0) / inWindow.length,
        y: inWindow.reduce(function (sum, record) { return sum + record.y; }, 0) / inWindow.length,
      });
    }
    return points;
  }
  function spineOf(history) {
    if (history.spine) return history.spine;
    ensureLayout(history);
    var iteration = history.iteration;
    var nowPoint = { x: WORLD_WIDTH / 2, y: PROLOGUE_BOTTOM_PIXELS - 20 };
    var trunk = [nowPoint].concat(eventCentroids(history, FUTURE_TOP_PIXELS - 40, FORK_PIXELS - 90));
    var knot = { x: trunk[trunk.length - 1].x, y: FORK_PIXELS - 80 };
    trunk.push(knot);
    var branch = [knot];
    var decisionStep = stepOfKind(iteration, "decision");
    var decisionRecord = decisionStep ? staticRecords[baseId(decisionStep.nodeId)] : null;
    if (decisionRecord) branch.push({ x: decisionRecord.x, y: decisionRecord.y - 4 });
    var endingStep = stepOfKind(iteration, "ending");
    var endingRecord = endingStep ? staticRecords[baseId(endingStep.nodeId)] : null;
    var endingTop = endingRecord ? endingRecord.y + endingRecord.extents.inY - 6 : ENDING_ROW_PIXELS - 30;
    branch = branch.concat(eventCentroids(history, FORK_PIXELS + 40, endingTop - 60));
    if (endingRecord) branch.push({ x: endingRecord.x, y: endingTop });
    history.spine = { trunk: trunk, branch: branch, endingRecord: endingRecord, decisionRecord: decisionRecord };
    return history.spine;
  }
  function smoothPathThrough(points) {
    if (points.length < 2) return "";
    var pathData = "M" + points[0].x.toFixed(1) + " " + points[0].y.toFixed(1);
    for (var pointIndex = 0; pointIndex < points.length - 1; pointIndex++) {
      var before = points[Math.max(0, pointIndex - 1)];
      var from = points[pointIndex];
      var to = points[pointIndex + 1];
      var after = points[Math.min(points.length - 1, pointIndex + 2)];
      pathData += " C" + (from.x + (to.x - before.x) / 6).toFixed(1) + " " + (from.y + (to.y - before.y) / 6).toFixed(1) + " " +
        (to.x - (after.x - from.x) / 6).toFixed(1) + " " + (to.y - (after.y - from.y) / 6).toFixed(1) + " " + to.x.toFixed(1) + " " + to.y.toFixed(1);
    }
    return pathData;
  }
  function makeSpineElement(points) {
    var element = createSvgElement("path", { d: smoothPathThrough(points), fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" }, layers.spines);
    element.style.display = "none";
    return { element: element, length: element.getTotalLength(), state: "" };
  }
  // Styles a spine only when its look changes; progress < 1 draws it on.
  // Widths are screen pixels (the stroke does not scale with the camera). clipped: drawn only above the sweep line.
  function styleSpine(spine, color, width, opacity, progress, clipped) {
    var drawProgress = progress === undefined ? 1 : progress;
    var state = opacity <= 0.001 || drawProgress <= 0 ? "hidden" : color + "|" + width + "|" + opacity.toFixed(2) + "|" + drawProgress.toFixed(3) + "|" + (clipped ? "clip" : "");
    if (state === spine.state) return;
    spine.state = state;
    if (state === "hidden") { spine.element.style.display = "none"; return; }
    spine.element.style.display = "";
    if (clipped) spine.element.setAttribute("clip-path", "url(#sweep-clip)"); else spine.element.removeAttribute("clip-path");
    spine.element.setAttribute("stroke", color);
    spine.element.setAttribute("stroke-width", String(width));
    spine.element.setAttribute("opacity", opacity.toFixed(2));
    if (drawProgress < 1) {
      spine.element.setAttribute("stroke-dasharray", spine.length.toFixed(1) + " " + spine.length.toFixed(1));
      spine.element.setAttribute("stroke-dashoffset", ((1 - drawProgress) * spine.length).toFixed(1));
    } else {
      spine.element.removeAttribute("stroke-dasharray");
      spine.element.removeAttribute("stroke-dashoffset");
    }
  }
  function landscapeSpine(historyIndex) {
    if (!landscapeSpines[historyIndex]) {
      var spine = spineOf(histories[historyIndex]);
      landscapeSpines[historyIndex] = makeSpineElement(spine.trunk.concat(spine.branch.slice(1)));
    }
    return landscapeSpines[historyIndex];
  }

  function buildActs() {
    acts = [];
    actsCues = [];
    var beat = 0;
    function addAct(act) {
      act.index = acts.length;
      act.speed = ACT_SPEEDS[act.index];
      act.start = beat;
      var localBeat = 0;
      act.steps.forEach(function (step) { step.start = localBeat; localBeat += step.length; });
      act.length = localBeat;
      (act.cues || []).forEach(function (cue) { cue.beat += act.start; actsCues.push(cue); });
      beat += localBeat;
      acts.push(act);
    }
    var totalFutures = story.iterations.length;

    // ── Act 0 · Where we stand ──
    var act0 = { name: ACT_NAMES[0], steps: [], appear: {}, cues: [] };
    var intro = buildIntroSegments();
    act0.steps.push({
      kind: "intro", length: intro.length,
      camera: cameraOn(WORLD_WIDTH / 2, (headerTopPixels + PROLOGUE_BOTTOM_PIXELS) / 2, [], 2900),
      caption: { kicker: "Act 0 · " + ACT_NAMES[0], headline: "What has already happened", body: "Real technologies, when and by whom they were first made, and the events they made possible, " + PROLOGUE_FIRST_YEAR + "–" + (FUTURE_START_YEAR - 1) + ".", meta: "Every future on this sheet grows out of this past." },
    });
    var act0Beat = intro.length;
    var act0Shown = {};
    prologue.events.slice().sort(function (first, second) { return first.year - second.year; }).forEach(function (prologueEvent) {
      var tech = prologueNodeById[prologueEvent.techId];
      var newTechs = [];
      (function reveal(techId) {
        if (act0Shown[techId]) return;
        prologue.edges.forEach(function (edge) { if (edge.kind === "lineage" && edge.to === techId) reveal(edge.from); });
        act0Shown[techId] = true;
        newTechs.push(techId);
      })(tech.id);
      newTechs.forEach(function (techId, techIndex) {
        act0.appear[techId] = act0Beat + 0.5 * techIndex / Math.max(1, newTechs.length);
        act0.cues.push({ beat: act0.appear[techId], kind: "tech", position: staticRecords[techId].x / WORLD_WIDTH });
      });
      act0.appear[prologueEvent.id] = act0Beat + 0.55;
      act0.cues.push({ beat: act0Beat + 0.55, kind: "event", position: staticRecords[prologueEvent.id].x / WORLD_WIDTH });
      var record = staticRecords[prologueEvent.id];
      act0.steps.push({
        kind: "event", nodeId: prologueEvent.id, year: Math.floor(prologueEvent.year), length: 1.9,
        camera: cameraOn(record.x, record.y, [record, staticRecords[tech.id]], 1500),
        caption: { kicker: monthYearText(prologueEvent.year) + " · The real past", headline: plainLabel(prologueEvent), body: prologueEvent.note, meta: "Made possible by " + titleCase(plainLabel(tech)) + ", first made by " + titleCase(tech.actor) + " in " + tech.year + "." },
      });
      act0Beat += 1.9;
    });
    act0.steps[0].camera = act0.steps[1].camera;
    act0.steps.push({
      kind: "now", length: 2.1,
      camera: cameraOn(WORLD_WIDTH / 2, PROLOGUE_BOTTOM_PIXELS + 40, [], 2700),
      caption: { kicker: "Now · the end of " + (FUTURE_START_YEAR - 1), headline: "We are here", body: "Everything above the red line has happened. Everything below it is simulated: " + totalFutures + " futures, " + FUTURE_START_YEAR + " to 2085, played out by the game's engine.", meta: "Companies, states and institutions keep choosing. Which of these futures we get depends on what they choose." },
    });
    addAct(act0);

    // ── Act 1 · One future ──
    var firstHistory = ensureLayout(histories[0]);
    var firstIteration = firstHistory.iteration;
    var act1 = { name: ACT_NAMES[1], history: firstHistory, steps: [], appear: {}, edgeAppear: {}, isKey: {}, isKeyEdge: {}, cues: [] };
    act1.steps.push({
      kind: "intro", length: 4,
      camera: cameraOn(WORLD_WIDTH / 2, PROLOGUE_BOTTOM_PIXELS + 260, [], 2900),
      caption: { kicker: "Act 1 · " + ACT_NAMES[1], headline: "One future, from " + FUTURE_START_YEAR, body: "One complete history played by the game's engine. Dark names are its turning points; faint ones are everything else that happened along the way.", meta: "In " + story.forkYear + ", " + story.protagonist.name + " will have to choose." },
    });
    var keyIndexes = selectKeySteps(firstIteration, 15);
    var keySteps = keyIndexes.map(function (stepIndex) { return firstIteration.steps[stepIndex]; });
    keySteps.forEach(function (step) {
      act1.isKey[step.nodeId] = true;
      (step.edges || []).forEach(function (edgeId) { act1.isKeyEdge[edgeId] = true; act1.isKey[edgeId.split(">")[0]] = true; });
    });
    (firstIteration.startingTechs || []).forEach(function (startingStep, startingIndex) {
      act1.appear[startingStep.nodeId] = 0.8 + 2 * startingIndex / Math.max(1, firstIteration.startingTechs.length);
      (startingStep.edges || []).forEach(function (edgeId) { act1.edgeAppear[edgeId] = act1.appear[startingStep.nodeId]; });
    });
    var act1Beat = 4;
    var nextBackground = 0;
    keySteps.forEach(function (step) {
      var stepLength = step.kind === "ending" ? 7 : step.kind === "decision" ? 5.5 : 4.5;
      // Everything up to this year enters in faint ink as the story passes it.
      for (; nextBackground < firstIteration.steps.length && firstIteration.steps[nextBackground].year <= step.year; nextBackground++) {
        var backgroundStep = firstIteration.steps[nextBackground];
        if (act1.appear[backgroundStep.nodeId] === undefined) act1.appear[backgroundStep.nodeId] = act1Beat + 0.1;
        (backgroundStep.edges || []).forEach(function (edgeId) {
          if (act1.edgeAppear[edgeId] === undefined) act1.edgeAppear[edgeId] = act1Beat + 0.1;
          var sourceId = edgeId.split(">")[0];
          if (act1.appear[sourceId] === undefined && !staticRecords[sourceId]) act1.appear[sourceId] = act1Beat + 0.05;
        });
      }
      act1.appear[step.nodeId] = Math.min(act1.appear[step.nodeId] === undefined ? Infinity : act1.appear[step.nodeId], act1Beat + 0.35);
      (step.edges || []).forEach(function (edgeId) {
        act1.edgeAppear[edgeId] = Math.min(act1.edgeAppear[edgeId] === undefined ? Infinity : act1.edgeAppear[edgeId], act1Beat + 0.15);
        var sourceId = edgeId.split(">")[0];
        if (!staticRecords[sourceId]) {
          act1.appear[sourceId] = Math.min(act1.appear[sourceId] === undefined ? Infinity : act1.appear[sourceId], act1Beat + 0.05);
          if (unionNode(sourceId).kind === "tech" && firstHistory.layout.records[sourceId]) act1.cues.push({ beat: act1Beat + 0.05, kind: "tech", position: firstHistory.layout.records[sourceId].x / WORLD_WIDTH });
        }
      });
      var record = staticRecords[step.nodeId] || firstHistory.layout.records[step.nodeId];
      var relatedRecords = (step.edges || []).map(function (edgeId) { var sourceId = edgeId.split(">")[0]; return staticRecords[sourceId] || firstHistory.layout.records[sourceId]; });
      var node = record.node;
      var caption;
      if (step.kind === "event") {
        var categoryWord = { politics: "Politics", milestone: "World milestone", forecast: "A published forecast" }[node.category] || "Event";
        var parents = parentNamesOf(step);
        caption = {
          kicker: step.year + " · " + categoryWord,
          headline: plainLabel(node), body: node.note,
          meta: (node.category === "forecast" ? "" : "In " + step.place + ". ") + (parents.length && node.category !== "milestone" ? "Made possible by " + parents.join(", ") + ". " : "") + shareText(step.nodeId),
        };
        act1.cues.push({ beat: act1Beat + 0.35, kind: "event", position: record.x / WORLD_WIDTH });
      } else if (step.kind === "decision") {
        caption = { kicker: story.forkYear + " · A choice", headline: story.protagonist.name + " chooses: " + firstIteration.policyLabel, body: node.note, meta: "One of five possible choices. Act 2 plays the other four." };
        act1.cues.push({ beat: act1Beat + 0.35, kind: "decision" });
      } else {
        caption = { kicker: step.year + " · How this future ends", headline: titleCase(story.endings[firstIteration.ending].label), body: story.endings[firstIteration.ending].text, meta: "Finale: " + node.finale + ". " + endingTotals[firstIteration.ending] + " of " + totalFutures + " futures end this way." };
        act1.cues.push({ beat: act1Beat + 0.6, kind: "ending", endingKey: node.endingKey });
      }
      act1.steps.push({
        kind: step.kind, nodeId: step.nodeId, year: step.year, length: stepLength,
        camera: cameraOn(record.x, record.y, relatedRecords.concat([record]), step.kind === "ending" ? 1800 : 1600),
        caption: caption,
      });
      act1Beat += stepLength;
    });
    addAct(act1);

    // ── Act 2 · Five choices ──
    var branchHistories = histories.slice(0, BRANCH_COUNT).map(ensureLayout);
    var branchEventSets = branchHistories.map(function (history) {
      var ids = {};
      history.iteration.steps.forEach(function (step) { if (step.kind === "event" && step.year >= story.forkYear) ids[baseId(step.nodeId)] = step; });
      return ids;
    });
    var act2 = { name: ACT_NAMES[2], steps: [], cues: [] };
    act2.steps.push({
      kind: "intro", length: 5,
      camera: cameraForSpan(WORLD_WIDTH / 2, PROLOGUE_BOTTOM_PIXELS - 120, FORK_PIXELS + 220, 3300),
      caption: { kicker: "Act 2 · " + ACT_NAMES[2], headline: "Same past, five choices", body: "Up to " + story.forkYear + " the world is identical: same seed, same dice. Then " + story.protagonist.name + " chooses one of five policies, and only that changes.", meta: "The ink line is the shared past; each red line follows where one future's events fall, year by year." },
    });
    var act2Beat = 5;
    branchHistories.forEach(function (history, branchIndex) {
      var iteration = history.iteration;
      var spine = spineOf(history);
      var sweepFrom = FORK_PIXELS - 80;
      var sweepTo = spine.endingRecord ? spine.endingRecord.y + 30 : ENDING_ROW_PIXELS;
      var lastYearY = Math.min(sweepTo, yearToPixels(iteration.endYear) + 50);
      // Most of the sweep goes through the years this future lived; the rest drops quickly to its ending.
      var sweepAt = function (progress) {
        var through = clampUnit(progress / 0.85);
        if (through < 0.8) return sweepFrom + (lastYearY - sweepFrom) * easeInOut(through / 0.8);
        return lastYearY + (sweepTo - lastYearY) * easeInOut((through - 0.8) / 0.2);
      };
      var onlyHere = Object.keys(branchEventSets[branchIndex]).filter(function (eventId) {
        return branchEventSets.every(function (otherSet, otherIndex) { return otherIndex === branchIndex || !otherSet[eventId]; });
      }).map(function (eventId) { return branchEventSets[branchIndex][eventId]; })
        .sort(function (first, second) { return first.year - second.year; })
        .slice(0, 3).map(function (step) { return plainLabel(unionNode(step.nodeId)) + " (" + step.year + ")"; });
      var endingLabel = titleCase(story.endings[iteration.ending].label);
      act2.steps.push({
        kind: "branch", branchIndex: branchIndex, history: history, length: 9, sweepAt: sweepAt,
        cameraAt: function (progress) {
          var width = 3050;
          var height = width * stageAspect;
          var sweepY = sweepAt(progress);
          var centreY = Math.min(Math.max(sweepY + height * 0.1, FORK_PIXELS - 260 + height / 2), ENDING_ROW_PIXELS + 340 - height / 2);
          return { x: WORLD_WIDTH / 2 - width / 2, y: centreY - height / 2, width: width, height: height };
        },
        caption: {
          kicker: "Choice " + (branchIndex + 1) + " of " + BRANCH_COUNT + " · " + story.forkYear,
          headline: story.protagonist.name + ": " + iteration.policyLabel + " → " + endingLabel,
          body: story.endings[iteration.ending].text,
          meta: (branchIndex === 0 ? "The future you just watched. " : "") + "Ends in " + iteration.endYear + "." + (onlyHere.length ? " Only in this future: " + onlyHere.join(", ") + "." : ""),
        },
      });
      act2.cues.push({ beat: act2Beat + 0.3, kind: "decision" });
      act2.cues.push({ beat: act2Beat + 9 * 0.85, kind: "ending", endingKey: iteration.ending });
      act2Beat += 9;
    });
    act2.steps.push({
      kind: "summary", length: 8,
      cameraAt: function () { return cameraForSpan(WORLD_WIDTH / 2, PROLOGUE_BOTTOM_PIXELS - 80, BAND_TOP_PIXELS - 30, 3300); },
      caption: {
        kicker: "Act 2 · One choice, five endings",
        headline: "The same world, five ways out",
        body: branchHistories.map(function (history) { return history.iteration.policyLabel + " → " + titleCase(story.endings[history.iteration.ending].label) + " (" + history.iteration.endYear + ")"; }).join(" · "),
        meta: "A single decision by one actor was enough to send the world to a different ending.",
      },
    });
    addAct(act2);

    // ── Act 3 · The landscape ──
    var landscapeCount = histories.length - BRANCH_COUNT;
    var accumulateLength = landscapeCount * ACT3_SECONDS_PER_HISTORY;
    var act3 = { name: ACT_NAMES[3], steps: [], cues: [] };
    act3.steps.push({
      kind: "intro", length: 4,
      camera: cameraForSpan(WORLD_WIDTH / 2, PROLOGUE_BOTTOM_PIXELS - 80, FUTURE_TOP_PIXELS + 1400, 3300),
      caption: { kicker: "Act 3 · " + ACT_NAMES[3], headline: landscapeCount + " more futures", body: "Now everything changes at once: new seeds, new dice, every actor choosing differently. Each future leaves its trace; routes taken often grow darker.", meta: "" },
    });
    act3.steps.push({
      kind: "accumulate", length: accumulateLength,
      cameraAt: function (progress) {
        var width = 3300;
        var height = width * stageAspect;
        var topCentre = PROLOGUE_BOTTOM_PIXELS - 80 + height / 2;
        var bottomCentre = BAND_TOP_PIXELS + 60 - height / 2;
        var centreY = topCentre + (bottomCentre - topCentre) * easeInOut(clampUnit(progress));
        return { x: WORLD_WIDTH / 2 - width / 2, y: centreY - height / 2, width: width, height: height };
      },
      caption: null,
    });
    var nearlyAlways = Object.keys(historiesWith).filter(function (nodeId) { return nodeById[nodeId] && nodeById[nodeId].kind === "event" && historiesWith[nodeId] >= 0.9 * totalFutures; }).length;
    var rarely = Object.keys(historiesWith).filter(function (nodeId) { return nodeById[nodeId] && nodeById[nodeId].kind === "event" && historiesWith[nodeId] <= 0.1 * totalFutures; }).length;
    var commonest = Object.keys(endingTotals).sort(function (first, second) { return endingTotals[second] - endingTotals[first]; })[0];
    act3.steps.push({
      kind: "landscape", length: 14,
      cameraAt: function () { return cameraForSpan(WORLD_WIDTH / 2, PROLOGUE_BOTTOM_PIXELS - 120, BAND_TOP_PIXELS + 190, 3300); },
      caption: {
        kicker: "Act 3 · " + totalFutures + " futures, one sheet",
        headline: "What is fixed, and what is still a choice",
        body: nearlyAlways + " events happen in nearly every future. " + rarely + " happen in fewer than one in ten. No ending is certain: the most common, " + titleCase(story.endings[commonest].label) + ", comes in " + endingTotals[commonest] + " of " + totalFutures + ".",
        meta: "Where do we stand? At the top of the sheet, where every one of these paths is still open.",
      },
    });
    for (var landscapeIndex = 0; landscapeIndex < landscapeCount; landscapeIndex++) {
      var iteration = histories[BRANCH_COUNT + landscapeIndex].iteration;
      var endingRecord = staticRecords[baseId(stepOfKind(iteration, "ending").nodeId)];
      act3.cues.push({ beat: 4 + landscapeIndex * ACT3_SECONDS_PER_HISTORY, kind: "trace", position: endingRecord ? endingRecord.x / WORLD_WIDTH : 0.5 });
    }
    addAct(act3);

    totalBeats = beat;
  }

  function actAt(beatPosition) {
    for (var actIndex = acts.length - 1; actIndex >= 0; actIndex--) if (acts[actIndex].start <= beatPosition) return acts[actIndex];
    return acts[0];
  }
  function stepCamera(step, progress) { return step.cameraAt ? step.cameraAt(progress) : step.camera; }
  function stepBefore(act, stepIndex) {
    if (stepIndex > 0) return act.steps[stepIndex - 1];
    var previousAct = acts[(act.index - 1 + acts.length) % acts.length];
    return previousAct.steps[previousAct.steps.length - 1];
  }
  // How many futures have reached their ending by this moment, which ending just came, and which choices were made.
  function actsState(act, stepIndex, localBeat) {
    var state = { counts: {}, current: null, decided: {}, deciding: null, counted: 0 };
    function count(history) { state.counts[history.iteration.ending] = (state.counts[history.iteration.ending] || 0) + 1; state.counted += 1; }
    var step = act.steps[stepIndex];
    var progress = clampUnit((localBeat - step.start) / step.length);
    if (act.index === 1) {
      act.steps.forEach(function (candidate) {
        if (candidate.kind === "decision" && localBeat >= candidate.start + 0.35) state.deciding = baseId(candidate.nodeId);
        if (candidate.kind === "ending" && localBeat >= candidate.start + 0.6) { count(act.history); state.current = act.history.iteration.ending; }
      });
    } else if (act.index === 2) {
      count(histories[0]);
      act.steps.forEach(function (candidate, candidateIndex) {
        if (candidate.kind !== "branch") return;
        var decisionStep = stepOfKind(candidate.history.iteration, "decision");
        var reached = candidateIndex < stepIndex || (candidateIndex === stepIndex && progress >= 0.85);
        if (candidateIndex < stepIndex) state.decided[baseId(decisionStep.nodeId)] = true;
        if (candidateIndex === stepIndex) { state.deciding = baseId(decisionStep.nodeId); if (reached) state.current = candidate.history.iteration.ending; }
        if (reached && candidate.branchIndex > 0) count(candidate.history);
      });
    } else if (act.index === 3) {
      histories.slice(0, BRANCH_COUNT).forEach(count);
      var added = landscapeAdded(act, stepIndex, localBeat);
      for (var addedIndex = 0; addedIndex < added; addedIndex++) count(histories[BRANCH_COUNT + addedIndex]);
      if (step.kind === "accumulate" && added) state.current = histories[BRANCH_COUNT + added - 1].iteration.ending;
      story.nodes.forEach(function (node) { if (node.kind === "decision") state.decided[node.id] = true; });
    }
    return state;
  }
  function landscapeAdded(act, stepIndex, localBeat) {
    var accumulateStep = act.steps[1];
    if (act.steps[stepIndex].kind === "landscape") return histories.length - BRANCH_COUNT;
    if (localBeat < accumulateStep.start) return 0;
    return Math.min(histories.length - BRANCH_COUNT, Math.floor((localBeat - accumulateStep.start) / ACT3_SECONDS_PER_HISTORY) + 1);
  }

  function renderActs(beatPosition) {
    var act = actAt(beatPosition);
    var localBeat = beatPosition - act.start;
    var stepIndex = stepIndexAt(act, localBeat);
    var step = act.steps[stepIndex];
    var progress = clampUnit((localBeat - step.start) / step.length);
    var rate = eventsPerSecond * act.speed;
    var fadeBeats = Math.max(0.05, 0.45 * rate);
    var drawBeats = Math.max(0.08, 0.7 * rate);
    var actIndex = overviewMode ? -1 : act.index;

    // Camera: travels from the last shot to this one, then follows the shot if it moves.
    var camera;
    if (overviewMode) camera = requestedView || overviewCamera();
    else {
      var travelBeats = Math.min(step.length * 0.6, 1.5 * rate);
      var travel = easeInOut(clampUnit((localBeat - step.start) / Math.max(0.01, travelBeats)));
      camera = blendCamera(stepCamera(stepBefore(act, stepIndex), 1), stepCamera(step, progress), travel);
    }
    var windowAspect = stageElement.clientHeight / Math.max(1, stageElement.clientWidth);
    var centreY = camera.y + camera.height / 2;
    camera = { x: camera.x, width: camera.width, height: camera.width * windowAspect, y: centreY - camera.width * windowAspect / 2 };
    camera = applyFreeView(camera);
    stageElement.setAttribute("viewBox", camera.x.toFixed(1) + " " + camera.y.toFixed(1) + " " + camera.width.toFixed(1) + " " + camera.height.toFixed(1));

    var state = overviewMode ? { counts: endingTotals, current: null, decided: {}, deciding: null, counted: histories.length } : actsState(act, stepIndex, localBeat);

    // The real past, the five decision boxes and the endings row.
    Object.keys(staticRecords).forEach(function (nodeId) {
      var record = staticRecords[nodeId];
      var kind = record.node.kind;
      var opacity;
      if (kind === "decision") {
        opacity = actIndex <= 0 ? (overviewMode ? 0.42 : 0.22) : 0.38;
        if (state.decided[nodeId]) opacity = 0.75;
        if (state.deciding === nodeId) opacity = 1;
      } else if (kind === "ending") {
        opacity = actIndex === 0 ? 0.22 : 0.42;
        if (state.counts[record.node.endingKey]) opacity = 0.75;
        if (state.current === record.node.endingKey) opacity = 1;
      } else if (actIndex === 0) {
        var appearAt = act.appear[nodeId];
        opacity = appearAt !== undefined && localBeat >= appearAt ? Math.min(1, (localBeat - appearAt) / fadeBeats) : 0;
      } else opacity = actIndex === 1 ? 0.8 : 0.7;
      setGroupOpacity(record.group, opacity);
      if (record.group.tallyElement) {
        var endingCount = state.counts[record.node.endingKey] || 0;
        record.group.tallyElement.textContent = endingCount ? "× " + endingCount : "";
      }
    });
    staticEdgeRecords.forEach(function (edgeRecord) {
      if (actIndex === 0) drawOn(edgeRecord, act.appear[edgeRecord.edge.to] === undefined ? undefined : act.appear[edgeRecord.edge.to] - 0.15, localBeat, drawBeats, 1);
      else {
        edgeRecord.element.style.display = "";
        edgeRecord.element.setAttribute("opacity", actIndex >= 2 ? "0.4" : "0.55");
        edgeRecord.element.setAttribute("stroke-width", edgeRecord.isLineage ? "0.9" : "1.2");
        edgeRecord.element.removeAttribute("stroke-dasharray");
        edgeRecord.element.removeAttribute("stroke-dashoffset");
        edgeRecord.element.setAttribute("marker-end", edgeRecord.isLineage ? "url(#arrow-open)" : "url(#arrow-ink)");
      }
    });

    // Traces: the five branches once each is told, then the landscape as it accumulates.
    var traceCount = 0;
    if (overviewMode) traceCount = histories.length;
    else if (actIndex === 2) {
      act.steps.forEach(function (candidate, candidateIndex) { if (candidate.kind === "branch" && (candidateIndex < stepIndex || (candidateIndex === stepIndex && progress >= 0.95))) traceCount = candidate.branchIndex + 1; });
      if (step.kind === "summary") traceCount = BRANCH_COUNT;
    } else if (actIndex === 3) traceCount = BRANCH_COUNT + landscapeAdded(act, stepIndex, localBeat);
    if (traceCount !== lastTraceCount) {
      for (var traceIndex = 0; traceIndex < traceCount; traceIndex++) ensureLayout(histories[traceIndex]);
      traceElements.forEach(function (traceElement, index) { if (traceElement) traceElement.style.display = index < traceCount ? "" : "none"; });
      lastTraceCount = traceCount;
    }

    // Spines: the shared trunk and five red branches (act 2), then one faint line per future (act 3).
    var trunkProgress = actIndex === 2 && stepIndex === 0 ? clampUnit((localBeat - 0.6) / 3) : 1;
    styleSpine(trunkSpine, INK_COLOR, 3, actIndex >= 2 || overviewMode ? 0.85 : 0, trunkProgress);
    if (actIndex === 2 && step.kind === "branch") sweepClipRect.setAttribute("height", Math.max(0, step.sweepAt(progress) + 4000).toFixed(1));
    branchSpines.forEach(function (spine, branchIndex) {
      if (overviewMode || actIndex === 3) { styleSpine(spine, RED_COLOR, 1.6, 0.55); return; }
      if (actIndex !== 2) { styleSpine(spine, RED_COLOR, 1.6, 0); return; }
      var branchStepIndex = branchIndex + 1;
      if (stepIndex > branchStepIndex) styleSpine(spine, RED_COLOR, step.kind === "summary" ? 2.6 : 1.8, step.kind === "summary" ? 0.9 : 0.5);
      else if (stepIndex === branchStepIndex) styleSpine(spine, RED_COLOR, 3.4, 1, 1, true);
      else styleSpine(spine, RED_COLOR, 1.8, 0);
    });
    var addedNow = actIndex === 3 ? landscapeAdded(act, stepIndex, localBeat) : overviewMode ? histories.length - BRANCH_COUNT : 0;
    for (var landscapeIndex = 0; landscapeIndex < histories.length - BRANCH_COUNT; landscapeIndex++) {
      if (landscapeIndex >= addedNow) { if (landscapeSpines[landscapeIndex + BRANCH_COUNT]) styleSpine(landscapeSpines[landscapeIndex + BRANCH_COUNT], INK_COLOR, 0.8, 0); continue; }
      var spine = landscapeSpine(landscapeIndex + BRANCH_COUNT);
      var age = actIndex === 3 && step.kind === "accumulate" ? (localBeat - act.steps[1].start) - landscapeIndex * ACT3_SECONDS_PER_HISTORY : 99;
      if (age < 1.2) styleSpine(spine, RED_COLOR, 2.2, 0.9 - 0.5 * clampUnit(age / 1.2));
      else styleSpine(spine, INK_COLOR, 0.8, 0.2);
    }

    // Live labels: the future of act 1, then each branch of act 2 as the sweep passes its years.
    var keep = [];
    var sweepY = null;
    if (actIndex === 1 || (actIndex === 2 && stepIndex === 0 && localBeat < 1.6)) {
      var act1 = acts[1];
      var act1Local = actIndex === 1 ? localBeat : Infinity;
      var act1Fade = actIndex === 1 ? 1 : Math.max(0, 1 - localBeat / 1.5);
      keep.push(act1.history.index);
      var act1Drawn = drawHistory(act1.history);
      Object.keys(act1Drawn.records).forEach(function (nodeId) {
        var record = act1Drawn.records[nodeId];
        var appearAt = act1.appear[nodeId];
        var visible = appearAt !== undefined && act1Local >= appearAt ? Math.min(1, (act1Local - appearAt) / fadeBeats) : 0;
        setGroupOpacity(record.group, visible * (act1.isKey[nodeId] ? 1 : 0.26) * act1Fade);
        if (record.group.newTag) record.group.newTag.style.display = "none";
      });
      act1Drawn.edges.forEach(function (edgeRecord) {
        drawOn(edgeRecord, act1.edgeAppear[edgeRecord.edge.id], act1Local, drawBeats, (act1.isKeyEdge[edgeRecord.edge.id] ? 1 : 0.16) * act1Fade);
      });
    } else if (actIndex === 2 && step.kind === "branch") {
      sweepY = step.sweepAt(progress);
      var branchFade = progress < 0.9 ? 1 : Math.max(0, (1 - progress) / 0.1);
      keep.push(step.history.index);
      var branchDrawn = drawHistory(step.history);
      function yOf(nodeId) { var record = branchDrawn.records[nodeId] || staticRecords[nodeId]; return record ? record.y : 0; }
      Object.keys(branchDrawn.records).forEach(function (nodeId) {
        var record = branchDrawn.records[nodeId];
        var afterFork = record.y > FORK_PIXELS - 40;
        setGroupOpacity(record.group, afterFork && record.y <= sweepY ? 0.62 * branchFade : 0);
        if (record.group.newTag) record.group.newTag.style.display = "none";
      });
      branchDrawn.edges.forEach(function (edgeRecord) {
        var targetY = yOf(edgeRecord.edge.to);
        if (targetY > FORK_PIXELS - 40 && targetY <= sweepY) drawOn(edgeRecord, -1, 1, 1, 0.5 * branchFade);
        else edgeRecord.element.style.display = "none";
      });
    }
    keepDrawn(keep);
    divergenceMark.style.display = "none";

    // The cursor: the year being told.
    var cursorY = null;
    var cursorYear = null;
    if ((actIndex === 0 && step.kind === "event") || (actIndex === 1 && step.kind !== "intro")) {
      var cursorRecord = staticRecords[step.nodeId] || (drawnHistories[acts[1].history.index] && drawnHistories[acts[1].history.index].records[step.nodeId]);
      if (cursorRecord) { cursorY = cursorRecord.y - 34; cursorYear = step.year; }
    } else if (sweepY !== null) { cursorY = sweepY; cursorYear = Math.min(2085, Math.round(pixelsToYear(sweepY))); }
    cursorLine.style.display = cursorY !== null ? "" : "none";
    cursorLabel.style.display = cursorY !== null ? "" : "none";
    if (cursorY !== null) {
      cursorLine.setAttribute("x1", 70); cursorLine.setAttribute("x2", WORLD_WIDTH - 70);
      cursorLine.setAttribute("y1", cursorY); cursorLine.setAttribute("y2", cursorY);
      cursorLabel.setAttribute("x", Math.min(WORLD_WIDTH - 80, camera.x + camera.width - 30)); cursorLabel.setAttribute("y", cursorY - 9);
      cursorLabel.textContent = String(cursorYear);
    }

    // "We are here" on the 2027 line, from the moment act 0 reaches it.
    var nowOpacity = actIndex === 0 ? (step.kind === "now" ? clampUnit((localBeat - step.start - 0.6) / 0.8) : 0) : 1;
    nowMark.style.display = nowOpacity > 0.001 ? "" : "none";
    nowMark.setAttribute("opacity", nowOpacity.toFixed(2));
    var bandOpacity = overviewMode ? 1 : actIndex === 3 && step.kind === "landscape" ? clampUnit((localBeat - step.start - 1) / 1.5) : 0;
    bandGroup.setAttribute("opacity", bandOpacity.toFixed(2));

    renderIntro(actIndex === 0 && step.kind === "intro", localBeat - step.start);

    // Panels.
    renderTally(state.counts, state.current, state.counted);
    renderActStrip(actIndex, localBeat);
    if (overviewMode) {
      setCaption("overview", { kicker: "Futures charted after Alfred H. Barr, Jr., 1936", headline: "The real past, " + histories.length + " futures", body: "At the top, what has already happened. Below the red line, " + histories.length + " futures played by the game's engine, overlaid as traces.", meta: "Press Play: four acts, about four minutes. Where we stand, one future, five choices, the landscape." });
      document.getElementById("clock").textContent = "All " + histories.length + " futures";
      return;
    }
    if (step.kind === "accumulate") {
      var added = landscapeAdded(act, stepIndex, localBeat);
      var lastIteration = added ? histories[BRANCH_COUNT + added - 1].iteration : null;
      setCaption("act3:accumulate:" + added, {
        kicker: "Act 3 · Futures drawn: " + (BRANCH_COUNT + added) + " of " + histories.length,
        headline: lastIteration ? lastIteration.policyLabel + " → " + titleCase(story.endings[lastIteration.ending].label) : "",
        body: "New seeds, new dice, every actor choosing differently. Each future leaves its trace; routes taken often grow darker.",
        meta: lastIteration ? "This future ends in " + lastIteration.endYear + "." : "",
      });
    } else setCaption("act" + act.index + ":" + stepIndex, step.caption);
    document.getElementById("clock").textContent = cursorYear !== null ? String(cursorYear) : act.index === 0 ? "The real past" : "";
  }

  // The four acts as buttons in the transport bar.
  // One timeline for the whole loop, measured in real time at 1× (each act's beats divided by its tempo).
  // The act names stand over the points where their acts begin; a small tick marks each boundary.
  var timeline = null;
  // The intro is not on the timeline: the line starts moving when the real past begins.
  function introBeats() { return acts[0].steps[0].kind === "intro" ? acts[0].steps[0].length : 0; }
  function actSeconds(act) { return (act.length - (act.index === 0 ? introBeats() : 0)) / act.speed; }
  function timelineFraction(actIndex, localBeat) {
    if (actIndex < 0) return 0;
    var before = 0;
    for (var index = 0; index < actIndex; index++) before += actSeconds(acts[index]);
    var played = Math.max(0, localBeat - (actIndex === 0 ? introBeats() : 0));
    return clampUnit((before + played / acts[actIndex].speed) / timeline.totalSeconds);
  }
  function beatAtFraction(fraction) {
    var seconds = clampUnit(fraction) * timeline.totalSeconds;
    for (var index = 0; index < acts.length; index++) {
      var act = acts[index];
      var skipped = index === 0 ? introBeats() : 0;
      if (seconds <= actSeconds(act) || index === acts.length - 1) return act.start + Math.min(act.length - 0.001, skipped + Math.max(0, seconds) * act.speed);
      seconds -= actSeconds(act);
    }
    return 0;
  }
  function buildActStrip() {
    var strip = document.getElementById("act-strip");
    if (!strip) return;
    strip.hidden = !actsMode;
    if (!actsMode) return;
    document.querySelector(".transport .scrub").hidden = true;
    document.getElementById("clock").hidden = true;
    timeline = { totalSeconds: acts.reduce(function (sum, act) { return sum + actSeconds(act); }, 0), labels: [], startFractions: [] };
    var labelRow = document.createElement("div");
    labelRow.className = "timeline-labels";
    var bar = document.createElement("div");
    bar.className = "timeline-bar";
    bar.setAttribute("role", "slider");
    bar.setAttribute("aria-label", "Timeline");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    timeline.fill = document.createElement("div");
    timeline.fill.className = "timeline-fill";
    timeline.thumb = document.createElement("div");
    timeline.thumb.className = "timeline-thumb";
    bar.appendChild(timeline.fill);
    acts.forEach(function (act) {
      var startFraction = timelineFraction(act.index, 0);
      timeline.startFractions.push(startFraction);
      var label = document.createElement("button");
      label.type = "button";
      label.className = "act-label";
      label.textContent = act.name;
      label.addEventListener("click", function () { leaveOverview(); followStory(); setBeat(act.start + 0.001); });
      labelRow.appendChild(label);
      timeline.labels.push(label);
      if (act.index > 0) {
        var tick = document.createElement("span");
        tick.className = "timeline-tick";
        tick.style.left = (100 * startFraction).toFixed(2) + "%";
        bar.appendChild(tick);
      }
    });
    bar.appendChild(timeline.thumb);
    function scrubTo(clientX) {
      var bounds = bar.getBoundingClientRect();
      setBeat(beatAtFraction((clientX - bounds.left) / Math.max(1, bounds.width)));
    }
    bar.addEventListener("pointerdown", function (pointerEvent) {
      leaveOverview();
      try { bar.setPointerCapture(pointerEvent.pointerId); } catch (captureError) { /* pointer already gone */ }
      scrubTo(pointerEvent.clientX);
    });
    bar.addEventListener("pointermove", function (pointerEvent) { if (bar.hasPointerCapture && bar.hasPointerCapture(pointerEvent.pointerId)) scrubTo(pointerEvent.clientX); });
    strip.appendChild(labelRow);
    strip.appendChild(bar);
    timeline.labelRow = labelRow;
    timeline.bar = bar;
    placeTimelineLabels();
    // Re-place the names whenever the line changes width (window size, fonts, anything else in the bar).
    if (window.ResizeObserver) new ResizeObserver(placeTimelineLabels).observe(labelRow);
    else window.addEventListener("resize", placeTimelineLabels);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeTimelineLabels);
  }
  // Each name starts at its act's point on the line; one that would run past the end is pulled back to fit.
  function placeTimelineLabels() {
    if (!timeline) return;
    var rowWidth = timeline.labelRow.clientWidth;
    timeline.labels.forEach(function (label, index) {
      var left = timeline.startFractions[index] * rowWidth;
      label.style.left = Math.max(0, Math.min(left, rowWidth - label.offsetWidth)).toFixed(1) + "px";
    });
  }
  var lastStripIndex = null;
  function renderActStrip(actIndex, localBeat) {
    if (!timeline) return;
    var percent = (100 * timelineFraction(actIndex, localBeat)).toFixed(2) + "%";
    if (timeline.fill.style.width !== percent) { timeline.fill.style.width = percent; timeline.thumb.style.left = percent; }
    timeline.bar.setAttribute("aria-valuenow", String(Math.round(parseFloat(percent))));
    if (actIndex === lastStripIndex) return;
    lastStripIndex = actIndex;
    timeline.labels.forEach(function (label, index) {
      label.classList.toggle("current", index === actIndex);
      label.setAttribute("aria-current", index === actIndex ? "step" : "false");
    });
  }

  // ── Playback: loops forever ───────────────────────────────────────────────
  var currentBeat = 0;
  var isPlaying = false;
  var lastFrameStamp = null;
  var scrubber = document.getElementById("scrubber");
  var playButton = document.getElementById("play-button");
  var overlay = document.getElementById("play-overlay");
  var paceInput = document.getElementById("pace");
  var paceOutput = document.getElementById("pace-value");

  function setBeat(beatPosition) {
    currentBeat = ((beatPosition % totalBeats) + totalBeats) % totalBeats;
    scrubber.value = String(Math.round(10000 * currentBeat / totalBeats));
    paintRange(scrubber);
    render(currentBeat);
  }
  // Sounds play only while the sequence plays forward, for the cues crossed since the last frame.
  function spansBetween(fromBeat, toBeat) {
    var all = [prologueSpan].concat(histories);
    return all.filter(function (span) { return span.start + span.length > fromBeat && span.start <= toBeat; });
  }
  function cuesBetween(fromBeat, toBeat) {
    if (actsMode) return actsCues.filter(function (cue) { return cue.beat > fromBeat && cue.beat <= toBeat; });
    var crossed = [];
    spansBetween(fromBeat, toBeat).forEach(function (span) {
      span.cues.forEach(function (cue) { if (cue.beat > fromBeat && cue.beat <= toBeat) crossed.push(cue); });
    });
    return crossed;
  }
  function playCues(fromBeat, toBeat) {
    if (!window.HistorySound || !window.HistorySound.isEnabled()) return;
    var crossed = toBeat >= fromBeat ? cuesBetween(fromBeat, toBeat) : cuesBetween(fromBeat, totalBeats).concat(cuesBetween(-1, toBeat));
    crossed.slice(-6).forEach(function (cue) {
      if (cue.position === undefined && cue.kind !== "decision" && cue.kind !== "ending") return;
      var delaySeconds = Math.max(0, (cue.beat - fromBeat) / Math.max(0.05, rateAt(cue.beat))) * 0.25;
      if (cue.kind === "tech" || cue.kind === "trace") window.HistorySound.technology(cue.position, delaySeconds);
      else if (cue.kind === "event") window.HistorySound.event(cue.position, { isNew: cue.isNew, isDivergence: cue.isDivergence }, delaySeconds);
      else if (cue.kind === "decision") window.HistorySound.decision(delaySeconds);
      else if (cue.kind === "ending") window.HistorySound.ending(cue.endingKey, delaySeconds);
    });
  }
  function frame(stamp) {
    if (!isPlaying) return;
    if (freeView && !isDragging && performance.now() - lastFreeTouch > FREE_VIEW_IDLE_MS) followStory();
    if (lastFrameStamp !== null) {
      var beatBefore = currentBeat;
      setBeat(currentBeat + rateAt(currentBeat) * Math.min(0.25, (stamp - lastFrameStamp) / 1000));
      playCues(beatBefore, currentBeat);
    }
    lastFrameStamp = stamp;
    requestAnimationFrame(frame);
  }
  // ── Free view: drag the sheet to look around what has been drawn so far ──
  // Drag (or two-finger scroll) pans, pinch or ctrl+scroll zooms. The story keeps playing underneath;
  // "Follow the story", F, Esc or a double-click hands the camera back, and while playing it returns
  // by itself after FREE_VIEW_IDLE_MS without a touch.
  var FREE_VIEW_IDLE_MS = 20000;
  var FOLLOW_EASE_MS = 900;
  var DRAG_THRESHOLD_PIXELS = 4;
  var freeView = null;
  var lastShownCamera = null;
  var returningFrom = null;
  var lastFreeTouch = 0;
  var isDragging = false;
  var renderQueued = false;
  var followButton = document.getElementById("follow-button");
  function stageAspectNow() { return stageElement.clientHeight / Math.max(1, stageElement.clientWidth); }
  function requestRender() {
    if (isPlaying || renderQueued) return;
    renderQueued = true;
    requestAnimationFrame(function () { renderQueued = false; render(currentBeat); });
  }
  // Called by both renderers with the story's camera; returns the camera actually shown.
  function applyFreeView(storyCamera) {
    var aspect = stageAspectNow();
    var shown = storyCamera;
    if (freeView) shown = { x: freeView.x, y: freeView.y, width: freeView.width, height: freeView.width * aspect };
    else if (returningFrom) {
      var easeProgress = (performance.now() - returningFrom.startedAt) / FOLLOW_EASE_MS;
      if (easeProgress >= 1) returningFrom = null;
      else {
        shown = blendCamera(returningFrom.camera, storyCamera, easeInOut(easeProgress));
        shown.height = shown.width * aspect;
        requestRender();
      }
    }
    lastShownCamera = shown;
    return shown;
  }
  function clampFreeView() {
    var aspect = stageAspectNow();
    var widest = Math.max(WORLD_WIDTH * 1.6, (WORLD_HEIGHT - headerTopPixels + 400) / aspect);
    freeView.width = Math.min(widest, Math.max(500, freeView.width));
    var height = freeView.width * aspect;
    freeView.x = Math.min(WORLD_WIDTH - freeView.width * 0.25, Math.max(-freeView.width * 0.75, freeView.x));
    freeView.y = Math.min(WORLD_HEIGHT - height * 0.25, Math.max(headerTopPixels - height * 0.75, freeView.y));
  }
  function showFollowButton(visible) { followButton.hidden = !visible; }
  function takeFreeView() {
    if (!freeView) {
      var from = lastShownCamera || overviewCamera();
      freeView = { x: from.x, y: from.y, width: from.width };
      returningFrom = null;
      showFollowButton(true);
    }
    lastFreeTouch = performance.now();
  }
  function followStory() {
    if (!freeView) return;
    returningFrom = { camera: { x: freeView.x, y: freeView.y, width: freeView.width, height: freeView.width * stageAspectNow() }, startedAt: performance.now() };
    freeView = null;
    showFollowButton(false);
    requestRender();
  }
  function panByScreen(deltaX, deltaY) {
    var unitsPerPixel = freeView.width / Math.max(1, stageElement.clientWidth);
    freeView.x -= deltaX * unitsPerPixel;
    freeView.y -= deltaY * unitsPerPixel;
    clampFreeView();
    requestRender();
  }
  function zoomAtScreen(clientX, clientY, factor) {
    var bounds = stageElement.getBoundingClientRect();
    var fractionX = (clientX - bounds.left) / Math.max(1, bounds.width);
    var fractionY = (clientY - bounds.top) / Math.max(1, bounds.height);
    var aspect = stageAspectNow();
    var pointX = freeView.x + fractionX * freeView.width;
    var pointY = freeView.y + fractionY * freeView.width * aspect;
    freeView.width *= factor;
    clampFreeView();
    freeView.x = pointX - fractionX * freeView.width;
    freeView.y = pointY - fractionY * freeView.width * aspect;
    clampFreeView();
    requestRender();
  }
  var activePointers = {};
  var gestureStart = null;
  function pointerList() { return Object.keys(activePointers).map(function (pointerId) { return activePointers[pointerId]; }); }
  function gestureOf(points) {
    var middleX = points.reduce(function (sum, point) { return sum + point.x; }, 0) / points.length;
    var middleY = points.reduce(function (sum, point) { return sum + point.y; }, 0) / points.length;
    var spread = points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;
    return { x: middleX, y: middleY, spread: spread, count: points.length };
  }
  stageElement.addEventListener("pointerdown", function (pointerEvent) {
    if (pointerEvent.pointerType === "mouse" && pointerEvent.button !== 0) return;
    activePointers[pointerEvent.pointerId] = { x: pointerEvent.clientX, y: pointerEvent.clientY };
    gestureStart = gestureOf(pointerList());
  });
  stageElement.addEventListener("pointermove", function (pointerEvent) {
    if (!activePointers[pointerEvent.pointerId]) return;
    activePointers[pointerEvent.pointerId] = { x: pointerEvent.clientX, y: pointerEvent.clientY };
    var now = gestureOf(pointerList());
    if (!gestureStart || now.count !== gestureStart.count) { gestureStart = now; return; }
    if (!isDragging) {
      if (Math.hypot(now.x - gestureStart.x, now.y - gestureStart.y) < DRAG_THRESHOLD_PIXELS && Math.abs(now.spread - gestureStart.spread) < DRAG_THRESHOLD_PIXELS) return;
      isDragging = true;
      document.body.classList.add("dragging");
      try { stageElement.setPointerCapture(pointerEvent.pointerId); } catch (captureError) { /* pointer already gone */ }
      takeFreeView();
    }
    lastFreeTouch = performance.now();
    if (now.count > 1 && gestureStart.spread > 0 && now.spread > 0) zoomAtScreen(now.x, now.y, gestureStart.spread / now.spread);
    panByScreen(now.x - gestureStart.x, now.y - gestureStart.y);
    gestureStart = now;
  });
  function endPointer(pointerEvent) {
    delete activePointers[pointerEvent.pointerId];
    gestureStart = pointerList().length ? gestureOf(pointerList()) : null;
    if (!gestureStart && isDragging) { isDragging = false; document.body.classList.remove("dragging"); }
  }
  stageElement.addEventListener("pointerup", endPointer);
  stageElement.addEventListener("pointercancel", endPointer);
  stageElement.addEventListener("wheel", function (wheelEvent) {
    wheelEvent.preventDefault();
    takeFreeView();
    var lineScale = wheelEvent.deltaMode === 1 ? 16 : wheelEvent.deltaMode === 2 ? stageElement.clientHeight : 1;
    if (wheelEvent.ctrlKey || wheelEvent.metaKey) zoomAtScreen(wheelEvent.clientX, wheelEvent.clientY, Math.exp(wheelEvent.deltaY * lineScale * 0.0025));
    else panByScreen(-wheelEvent.deltaX * lineScale, -wheelEvent.deltaY * lineScale);
  }, { passive: false });
  stageElement.addEventListener("dblclick", followStory);
  followButton.addEventListener("click", followStory);
  document.getElementById("intro-skip").addEventListener("click", skipIntro);
  window.addEventListener("resize", function () { if (freeView) { clampFreeView(); requestRender(); } });

  // Range inputs show how far along they are as a red (or ink) line.
  function paintRange(input) {
    var span = Number(input.max) - Number(input.min);
    input.style.setProperty("--fill", (100 * (Number(input.value) - Number(input.min)) / Math.max(1e-9, span)).toFixed(2) + "%");
  }

  function leaveOverview() { if (overviewMode) { overviewMode = false; overlay.hidden = true; } }
  function play() {
    if (window.HistorySound) window.HistorySound.unlock();
    leaveOverview();
    isPlaying = true;
    lastFrameStamp = null;
    playButton.textContent = "Pause";
    requestAnimationFrame(frame);
  }
  function pause() { isPlaying = false; playButton.textContent = "Play"; }
  function jumpHistory(direction) {
    leaveOverview();
    followStory();
    if (actsMode) {
      var targetAct = (actAt(currentBeat).index + direction + acts.length) % acts.length;
      setBeat(acts[targetAct].start + 0.001);
      return;
    }
    var span = spanAt(currentBeat);
    var currentIndex = span.isPrologue ? -1 : span.index;
    var targetIndex = currentIndex + direction;
    if (targetIndex < -1) targetIndex = histories.length - 1;
    if (targetIndex >= histories.length) targetIndex = -1;
    setBeat(targetIndex === -1 ? 0.001 : histories[targetIndex].start + 0.001);
  }

  // Panels float over the sheet; one button (or H) shows or hides them all. The choice is remembered per viewer.
  var panelToggle = document.getElementById("ui-toggle");
  var panelsStorageKey = actsMode ? "history-pathways-acts-panels-hidden" : "history-pathways-panels-hidden";
  function setPanelsHidden(hidden) {
    document.body.classList.toggle("ui-hidden", hidden);
    panelToggle.textContent = hidden ? "Show panels" : "Hide panels";
    panelToggle.setAttribute("aria-expanded", hidden ? "false" : "true");
    try { localStorage.setItem(panelsStorageKey, hidden ? "1" : "0"); } catch (storageError) { /* storage unavailable: the choice lasts this visit only */ }
  }
  panelToggle.addEventListener("click", function () { setPanelsHidden(!document.body.classList.contains("ui-hidden")); });
  // In the four acts the captions carry the story, so the panels start shown; the full replay starts with them hidden.
  // Either way, this viewer's last choice for that mode wins.
  var storedPanelsChoice = null;
  try { storedPanelsChoice = localStorage.getItem(panelsStorageKey); } catch (storageError) { /* default for the mode */ }
  setPanelsHidden(storedPanelsChoice === null ? !actsMode : storedPanelsChoice === "1");
  // ?panels=shown opens with the panels shown; ?panels=hidden forces them off.
  var panelsParameter = new URLSearchParams(location.search).get("panels");
  if (panelsParameter === "hidden" || panelsParameter === "shown") setPanelsHidden(panelsParameter === "hidden");
  window.addEventListener("resize", function () {
    stageAspect = stageElement.clientHeight / Math.max(1, stageElement.clientWidth);
    if (totalBeats) render(currentBeat);
  });

  // Sound on or off, beside the panel button so it stays reachable while the panels are hidden (or the M key).
  var soundToggle = document.getElementById("sound-toggle");
  function setSoundEnabled(isEnabled) {
    if (!window.HistorySound) return;
    window.HistorySound.setEnabled(isEnabled);
    soundToggle.textContent = isEnabled ? "Sound on" : "Sound off";
    soundToggle.setAttribute("aria-pressed", isEnabled ? "true" : "false");
  }
  if (window.HistorySound) setSoundEnabled(window.HistorySound.isEnabled()); else soundToggle.hidden = true;
  soundToggle.addEventListener("click", function () { setSoundEnabled(!window.HistorySound.isEnabled()); });

  function updatePace() {
    eventsPerSecond = Number(paceInput.value) * (actsMode ? ACTS_PACE_UNIT : 1);
    paceOutput.textContent = actsMode ? Number(paceInput.value).toFixed(1) + "×" : eventsPerSecond.toFixed(1) + " events/s";
    paintRange(paceInput);
  }

  playButton.addEventListener("click", function () { if (isPlaying) pause(); else play(); });
  document.getElementById("play-big").addEventListener("click", function () { freeView = null; showFollowButton(false); setBeat(0); play(); });
  document.getElementById("previous-button").addEventListener("click", function () { jumpHistory(-1); });
  document.getElementById("next-button").addEventListener("click", function () { jumpHistory(1); });
  scrubber.addEventListener("input", function () { leaveOverview(); pause(); setBeat(totalBeats * Number(scrubber.value) / 10000); });
  paceInput.addEventListener("input", updatePace);
  document.addEventListener("keydown", function (keyEvent) {
    var plainKey = !keyEvent.ctrlKey && !keyEvent.metaKey && !keyEvent.altKey && keyEvent.target.tagName !== "INPUT";
    if (keyEvent.code === "Space" && keyEvent.target === document.body) { keyEvent.preventDefault(); if (isPlaying) pause(); else play(); }
    if (actsMode && plainKey && (keyEvent.code === "ArrowLeft" || keyEvent.code === "ArrowRight")) jumpHistory(keyEvent.code === "ArrowLeft" ? -1 : 1);
    if ((keyEvent.code === "KeyF" || keyEvent.code === "Escape") && plainKey) followStory();
    if (keyEvent.code === "KeyM" && plainKey) setSoundEnabled(!window.HistorySound.isEnabled());
    if (keyEvent.code === "KeyH" && plainKey) setPanelsHidden(!document.body.classList.contains("ui-hidden"));
  });

  // Hovering a name while paused explains it.
  function attachHover(group, node, mark) {
    group.style.cursor = "help";
    group.addEventListener("mouseenter", function () {
      if (isPlaying || isDragging) return;
      var kindName = node.kind === "tech" ? "Technology" : node.kind === "decision" ? "Decision" : node.kind === "ending" ? "Ending" : "Event";
      var isReal = !!prologueNodeById[node.id];
      var lineageText = "";
      if (node.kind === "tech") {
        var buildsOn = lineageEdges.concat(prologue.edges.filter(function (edge) { return edge.kind === "lineage"; })).filter(function (edge) { return edge.to === node.id; })
          .map(function (edge) { var parent = prologueNodeById[edge.from] || nodeById[edge.from]; return parent ? titleCase(plainLabel(parent)) : ""; }).filter(Boolean);
        if (buildsOn.length) lineageText = "Builds on " + buildsOn.join(", ") + ". ";
      }
      setCaption("hover:" + node.id, {
        kicker: (isReal ? "The real past · " : "") + kindName + (mark && mark.when ? " · " + mark.when : ""),
        headline: plainLabel(node), body: node.note || "",
        meta: lineageText + (isReal ? "" : (node.detail || "") + (historiesWith[node.id] ? " Part of " + historiesWith[node.id] + " of " + histories.length + " simulated histories." : "")),
      });
    });
    group.addEventListener("mouseleave", function () { lastCaptionKey = null; render(currentBeat); });
  }

  function start() {
    while (stageElement.lastChild) stageElement.removeChild(stageElement.lastChild);
    ["paper", "axes", "traces", "spines", "cursor", "staticLineage", "staticEdges", "liveEdges", "staticBackings", "liveBackings", "staticNodes", "liveNodes", "marks", "yearLabels", "measure"].forEach(function (layerName) {
      layers[layerName] = createSvgElement("g", { "class": "layer-" + layerName }, stageElement);
    });
    layers.measure.setAttribute("opacity", "0");
    measureLayer = layers.measure;
    drawPaper(layers);
    layoutStaticSheet();
    drawAxes(layers);
    buildBand(layers);
    Object.keys(staticRecords).forEach(function (nodeId) { attachHover(staticRecords[nodeId].group, staticRecords[nodeId].node, staticRecords[nodeId].mark); });
    cursorLine = createSvgElement("line", { stroke: RED_COLOR, "stroke-width": "1.6", opacity: "0.55" }, layers.cursor);
    // Year labels sit above every node, on a paper halo, so text never hides them.
    cursorLabel = addText(layers.yearLabels, "", { "text-anchor": "end", "font-family": DISPLAY_FAMILY, "font-size": TYPE.cursor, "font-weight": "600", fill: RED_COLOR, "letter-spacing": "1" }, true);
    cursorLabel.setAttribute("stroke-width", "7");
    divergenceMark = createSvgElement("g", {}, layers.marks);
    createSvgElement("path", { d: "M-7 -6 L7 -6 L0 3 Z", fill: RED_COLOR }, divergenceMark);
    addText(divergenceMark, "HISTORY DIVERGES HERE", { x: 0, y: -12, "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": TYPE.divergence, "font-weight": "600", "letter-spacing": "1.5", fill: RED_COLOR }, true);
    // "We are here": the 2027 line is the present, where every future on the sheet is still open.
    nowMark = createSvgElement("g", { transform: "translate(" + (WORLD_WIDTH / 2) + " " + (PROLOGUE_BOTTOM_PIXELS - 20) + ")" }, layers.marks);
    createSvgElement("circle", { cx: 0, cy: 0, r: 9, fill: RED_COLOR }, nowMark);
    addText(nowMark, "WE ARE HERE", { x: 0, y: -22, "text-anchor": "middle", "font-family": "Oswald, 'Arial Narrow', sans-serif", "font-size": TYPE.now, "font-weight": "600", "letter-spacing": "4", fill: RED_COLOR }, true).setAttribute("stroke-width", "8");
    addText(nowMark, "THE END OF " + (FUTURE_START_YEAR - 1) + " · ABOVE, WHAT HAS HAPPENED · BELOW, WHAT MIGHT", { x: 0, y: 34, "text-anchor": "middle", "font-family": FONT_FAMILY, "font-size": "15", "font-weight": "600", "letter-spacing": "3", fill: RED_COLOR }, true);
    var sweepClip = createSvgElement("clipPath", { id: "sweep-clip", clipPathUnits: "userSpaceOnUse" }, stageElement.querySelector("defs"));
    sweepClipRect = createSvgElement("rect", { x: -4000, y: -4000, width: WORLD_WIDTH + 8000, height: 0 }, sweepClip);
    buildHistories();
    if (actsMode) {
      paceInput.min = "0.3";
      paceInput.max = "5";
      paceInput.value = "1";
      for (var branchIndex = 0; branchIndex < BRANCH_COUNT; branchIndex++) ensureLayout(histories[branchIndex]);
      var sharedSpine = spineOf(histories[0]);
      trunkSpine = makeSpineElement(sharedSpine.trunk);
      branchSpines = histories.slice(0, BRANCH_COUNT).map(function (history) {
        return makeSpineElement([sharedSpine.trunk[sharedSpine.trunk.length - 1]].concat(spineOf(history).branch.slice(1)));
      });
      buildActs();
      // The act strip replaces the previous and next buttons; the arrow keys still step through the acts.
      document.getElementById("previous-button").hidden = true;
      document.getElementById("next-button").hidden = true;
    } else nowMark.style.display = "none";
    buildActStrip();
    updatePace();
    document.getElementById("masthead-text").textContent = mastheadSentence();
    document.getElementById("footnote").textContent = footnoteSentence();
    if (actsMode) document.getElementById("controls-note").textContent = controlsSentence();
    else document.getElementById("controls-note").hidden = true;
    var params = new URLSearchParams(location.search);
    var requestedPosition = params.get("at");
    var requestedBeat = params.get("beat");
    if (requestedBeat !== null) { leaveOverview(); setBeat(Number(requestedBeat)); }
    else if (requestedPosition !== null) { leaveOverview(); setBeat(Number(requestedPosition) * totalBeats); }
    else setBeat(0);
    // ?autoplay=1 for an unattended screen: the loop starts without a click (sound waits for one).
    window.historyActs = acts.map(function (act) { return { name: act.name, start: act.start, length: act.length, steps: act.steps.map(function (step) { return { kind: step.kind, start: step.start, length: step.length, nodeId: step.nodeId }; }) }; });
    if (params.get("autoplay") === "1") { setBeat(0.001); play(); }
    setTimeout(layOutInBackground, 50);
  }

  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  fontsReady.then(start);
})();
