(function (global) {
  const REMOVABLE_TAGS = new Set([
    "metadata",
    "script",
    "foreignObject",
  ]);

  const EDITOR_PREFIXES = ["inkscape:", "sodipodi:", "sketch:", "dc:", "cc:", "rdf:", "adobe:", "i:", "v:"];

  function hasEditorPrefix(name) {
    const lower = name.toLowerCase();
    return EDITOR_PREFIXES.some((prefix) => lower.startsWith(prefix));
  }

  function cleanSvgNode(node) {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.COMMENT_NODE) {
        node.removeChild(child);
        continue;
      }

      if (child.nodeType === Node.ELEMENT_NODE) {
        const tagName = child.localName || child.tagName;
        if (REMOVABLE_TAGS.has(tagName) || hasEditorPrefix(child.tagName)) {
          node.removeChild(child);
          continue;
        }

        // Xóa thuộc tính event handler (on*) và metadata của công cụ thiết kế
        for (const attr of Array.from(child.attributes)) {
          const attrName = attr.name.toLowerCase();
          if (
            attrName.startsWith("on") ||
            attrName === "data-name" ||
            attrName === "xml:space" ||
            hasEditorPrefix(attr.name) ||
            (attrName.startsWith("xmlns:") && hasEditorPrefix(`${attrName.slice(6)}:`))
          ) {
            child.removeAttribute(attr.name);
          }
        }

        cleanSvgNode(child);

        // Xóa thẻ <defs> rỗng sau khi dọn con
        if (tagName === "defs" && child.children.length === 0) {
          node.removeChild(child);
        }
      }
    }
  }

  function cleanSvgLocally(rawSvg) {
    const trimmed = (rawSvg || "").trim();
    if (!trimmed.includes("<svg")) {
      throw new Error("Mã SVG không hợp lệ (không tìm thấy thẻ <svg>)");
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, "image/svg+xml");
    if (doc.querySelector("parsererror")) {
      throw new Error("Không phân tích được cú pháp XML của SVG");
    }

    const svgEl = doc.documentElement;
    if (!svgEl || (svgEl.localName || "").toLowerCase() !== "svg") {
      throw new Error("Thẻ gốc không phải là <svg>");
    }

    // Dọn thuộc tính trên thẻ <svg>
    for (const attr of Array.from(svgEl.attributes)) {
      const attrName = attr.name.toLowerCase();
      if (
        attrName.startsWith("on") ||
        attrName === "version" ||
        attrName === "xml:space" ||
        attrName === "enable-background" ||
        attrName === "data-name" ||
        hasEditorPrefix(attr.name) ||
        (attrName.startsWith("xmlns:") && hasEditorPrefix(`${attrName.slice(6)}:`))
      ) {
        svgEl.removeAttribute(attr.name);
      }
    }

    // Bỏ width/height cố định nếu đã có viewBox (tương tự plugin removeDimensions của SVGO)
    if (svgEl.hasAttribute("viewBox")) {
      svgEl.removeAttribute("width");
      svgEl.removeAttribute("height");
    }

    cleanSvgNode(svgEl);

    const serialized = new XMLSerializer().serializeToString(svgEl);
    return serialized
      .replace(/>\s+</g, "><")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  global.DesignSanitizeUtils = {
    cleanSvgLocally,
    formatBytes,
  };
})(window);
