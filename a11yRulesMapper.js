/**
 * Comprehensive mapping table and enricher for Axe-Core accessibility rules.
 * Enriches raw axe checks with WCAG criteria, Level, affected disability,
 * user-friendly explanations ("Why it matters"), and actionable recommendations.
 */

export const RULE_METADATA = {
  // ─── IMAGES ───
  "image-alt": {
    category: "Images",
    wcag: "1.1.1 Non-text Content",
    level: "A",
    disability: "Visual",
    whyItMatters: "Screen reader users cannot perceive graphical information unless a descriptive text equivalent is provided via an alt attribute.",
    recommendation: "Add an informative alt attribute describing the image's purpose. If the image is purely decorative, use alt=\"\" or aria-hidden=\"true\"."
  },
  "image-redundant-alt": {
    category: "Images",
    wcag: "1.1.1 Non-text Content",
    level: "A",
    disability: "Visual",
    whyItMatters: "Using text such as 'image of' or 'picture of' in the alt attribute is redundant because screen readers already announce the element as an image.",
    recommendation: "Remove redundant words like 'image', 'picture', or 'graphic' from the alt text."
  },
  "input-image-alt": {
    category: "Images",
    wcag: "1.1.1 Non-text Content",
    level: "A",
    disability: "Visual",
    whyItMatters: "Image buttons without alternative text leave screen reader users unaware of the button's action or purpose.",
    recommendation: "Provide a descriptive alt attribute on the <input type=\"image\"> element."
  },
  "area-alt": {
    category: "Images",
    wcag: "1.1.1 Non-text Content",
    level: "A",
    disability: "Visual",
    whyItMatters: "Interactive image map hotspots require accessible names so users know where the link leads.",
    recommendation: "Add a meaningful alt attribute to all active <area> elements."
  },
  "object-alt": {
    category: "Images",
    wcag: "1.1.1 Non-text Content",
    level: "A",
    disability: "Visual",
    whyItMatters: "Embedded <object> elements must provide alternative text for users who cannot access or render the plugin content.",
    recommendation: "Include fallback text or title attribute within the <object> element."
  },

  // ─── LINKS ───
  "link-name": {
    category: "Links",
    wcag: "2.4.4 Link Purpose (In Context)",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "Links without accessible names (or with generic labels like 'click here') make it impossible for screen reader users navigating by link lists to understand the link's destination.",
    recommendation: "Provide distinct, meaningful anchor text or an aria-label attribute that clearly indicates the link's destination."
  },
  "empty-link": {
    category: "Links",
    wcag: "2.4.4 Link Purpose (In Context)",
    level: "A",
    disability: "Visual, Motor",
    whyItMatters: "Empty links focusable via keyboard navigation confuse keyboard and screen reader users because they provide no indication of action or destination.",
    recommendation: "Remove empty <a> tags or supply them with meaningful text or an aria-label."
  },
  "link-in-text-block": {
    category: "Links",
    wcag: "1.4.1 Use of Color",
    level: "A",
    disability: "Visual (Color blindness)",
    whyItMatters: "Users with color blindness cannot distinguish links from surrounding text if color is the only visual differentiator.",
    recommendation: "Underline links or provide a secondary visual cue (borders, icons, font weight) in addition to color."
  },
  "target-blank": {
    category: "Links",
    wcag: "3.2.5 Change on Request",
    level: "AAA",
    disability: "Cognitive, Visual",
    whyItMatters: "Links opening in a new tab without warning can disorient users with cognitive disabilities or users navigating via screen readers.",
    recommendation: "Add visual and text notice (e.g. '(opens in a new tab)') or an aria-label notifying users."
  },

  // ─── BUTTONS ───
  "button-name": {
    category: "Buttons",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual, Motor",
    whyItMatters: "A button without text or an accessible name cannot be verbalized by assistive technologies, preventing users from understanding its function.",
    recommendation: "Ensure every button has visible text, an aria-label, or an aria-labelledby referencing descriptive text."
  },
  "input-button-name": {
    category: "Buttons",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "Input elements acting as buttons need clear value or aria-label attributes.",
    recommendation: "Add a descriptive value or aria-label attribute to input buttons."
  },

  // ─── FORMS ───
  "label": {
    category: "Forms",
    wcag: "1.3.1 Info and Relationships / 3.3.2 Labels or Instructions",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "Form fields without associated labels leave screen reader users guessing what input is expected, leading to high abandonment and submission errors.",
    recommendation: "Explicitly connect an <input> with a <label> using matching for and id attributes, or supply an aria-label."
  },
  "form-field-multiple-labels": {
    category: "Forms",
    wcag: "3.3.2 Labels or Instructions",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "Having multiple conflicting labels for a single form field causes assistive software to announce inconsistent or redundant information.",
    recommendation: "Combine labels or use aria-labelledby referencing the primary label text."
  },
  "select-name": {
    category: "Forms",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "Dropdown (<select>) menus without accessible names cannot be identified when tabbing through a form.",
    recommendation: "Attach a visible <label for=\"id\"> or aria-label to the <select> element."
  },
  "autocomplete-valid": {
    category: "Forms",
    wcag: "1.3.5 Identify Input Purpose",
    level: "AA",
    disability: "Cognitive, Motor",
    whyItMatters: "Proper autocomplete values allow browsers and assistive tools to auto-fill common personal data, aiding users with dexterity or memory challenges.",
    recommendation: "Use standard HTML autocomplete tokens (e.g. name, email, street-address, tel)."
  },

  // ─── HEADINGS ───
  "heading-order": {
    category: "Headings",
    wcag: "1.3.1 Info and Relationships / 2.4.6 Headings and Labels",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "Skipping heading levels (e.g. from <h2> directly to <h4>) breaks the document outline, making it difficult for screen reader users to grasp the content hierarchy.",
    recommendation: "Structure headings hierarchically without skipping levels (e.g. <h1> followed by <h2>, then <h3>)."
  },
  "empty-heading": {
    category: "Headings",
    wcag: "1.3.1 Info and Relationships / 2.4.6 Headings and Labels",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "Empty heading tags clutter the screen reader's heading navigation list without conveying any information.",
    recommendation: "Provide meaningful content inside headings or remove empty heading tags."
  },
  "page-has-heading-one": {
    category: "Headings",
    wcag: "1.3.1 Info and Relationships / 2.4.2 Page Titled",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "A primary <h1> gives users a quick, top-level understanding of the page's main topic when navigating by landmarks or headings.",
    recommendation: "Add exactly one descriptive <h1> element representing the main topic of the page."
  },
  "p-as-heading": {
    category: "Headings",
    wcag: "1.3.1 Info and Relationships",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "Visual styling (bold/large text) applied to paragraphs looks like a heading to sighted users but is invisible to assistive tools searching for headers.",
    recommendation: "Use genuine HTML heading elements (<h1>–<h6>) instead of styled paragraph tags."
  },

  // ─── ARIA ───
  "aria-allowed-attr": {
    category: "ARIA",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "Using ARIA attributes that are not supported on a given role causes assistive technologies to misinterpret the element state.",
    recommendation: "Remove unsupported ARIA attributes or adjust the role to one that permits them according to WAI-ARIA specs."
  },
  "aria-allowed-role": {
    category: "ARIA",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "Invalid ARIA roles cause assistive technologies to fall back to generic elements or ignore the element entirely.",
    recommendation: "Use valid W3C WAI-ARIA role names appropriate for the HTML element."
  },
  "aria-hidden-body": {
    category: "ARIA",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "Setting aria-hidden=\"true\" on <body> hides the entire web page from all screen reader users.",
    recommendation: "Never set aria-hidden=\"true\" on the document <body> element."
  },
  "aria-hidden-focus": {
    category: "ARIA",
    wcag: "4.1.2 Name, Role, Value / 2.4.3 Focus Order",
    level: "A",
    disability: "Visual, Motor",
    whyItMatters: "Focusable elements hidden with aria-hidden=\"true\" create 'ghost' tab stops where screen readers remain silent while keyboard focus is active.",
    recommendation: "Add tabindex=\"-1\" to focusable elements inside aria-hidden containers, or remove aria-hidden."
  },
  "aria-required-attr": {
    category: "ARIA",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "Certain ARIA roles (e.g. slider, combobox) require specific state attributes to function for screen reader users.",
    recommendation: "Supply all required ARIA attributes specified for the given role."
  },
  "aria-required-children": {
    category: "ARIA",
    wcag: "1.3.1 Info and Relationships",
    level: "A",
    disability: "Visual",
    whyItMatters: "Compound ARIA widgets (e.g. role='list', role='tablist') require specific child roles to preserve semantic relationships.",
    recommendation: "Ensure elements with parent roles contain appropriate child elements (e.g. tablist must contain tab)."
  },
  "aria-roles": {
    category: "ARIA",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "Misspelled or obsolete ARIA roles are ignored by browsers, stripping intended accessibility features.",
    recommendation: "Verify all role attribute values against the official WAI-ARIA specification."
  },
  "aria-valid-attr-value": {
    category: "ARIA",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "ARIA attributes with invalid or illegal values cause assistive tech to fail when computing widget states.",
    recommendation: "Ensure ARIA attribute values conform to expected data types (boolean, token, integer, ID reference)."
  },
  "aria-valid-attr": {
    category: "ARIA",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Visual",
    whyItMatters: "Unrecognized ARIA attributes are not communicated to screen reader users.",
    recommendation: "Spell ARIA attributes correctly (e.g. aria-expanded, aria-controls, aria-haspopup)."
  },

  // ─── COLOR & CONTRAST ───
  "color-contrast": {
    category: "Color & Contrast",
    wcag: "1.4.3 Contrast (Minimum)",
    level: "AA",
    disability: "Visual (Low vision, Color blindness, Elderly)",
    whyItMatters: "Text with low contrast against its background is difficult or impossible to read for users with moderately low vision or in bright lighting environments.",
    recommendation: "Ensure regular text has a contrast ratio of at least 4.5:1 and large text (18pt / 14pt bold) has at least 3:1 against its background."
  },
  "color-contrast-enhanced": {
    category: "Color & Contrast",
    wcag: "1.4.6 Contrast (Enhanced)",
    level: "AAA",
    disability: "Visual",
    whyItMatters: "High contrast ensures readability for users with severe vision loss who do not use contrast-enhancing assistive technology.",
    recommendation: "Increase contrast ratio to at least 7:1 for normal text and 4.5:1 for large text."
  },

  // ─── KEYBOARD ───
  "tabindex": {
    category: "Keyboard",
    wcag: "2.4.3 Focus Order",
    level: "A",
    disability: "Motor, Visual",
    whyItMatters: "Using positive tabindex values (tabindex > 0) disrupts the natural, predictable keyboard navigation flow.",
    recommendation: "Avoid positive tabindex values. Use tabindex=\"0\" to make elements focusable, or tabindex=\"-1\" for programmatic focus."
  },
  "accesskeys": {
    category: "Keyboard",
    wcag: "2.4.1 Bypass Blocks",
    level: "A",
    disability: "Motor, Cognitive",
    whyItMatters: "Duplicate or conflicting accesskey values cause keyboard shortcuts to behave unpredictably or override browser shortcuts.",
    recommendation: "Ensure all accesskey attributes on the page are unique and do not clash with standard browser keys."
  },
  "bypass": {
    category: "Keyboard",
    wcag: "2.4.1 Bypass Blocks",
    level: "A",
    disability: "Motor, Visual",
    whyItMatters: "Keyboard users must repeatedly tab through extensive navigation menus on every page unless a 'Skip to Main Content' link is provided.",
    recommendation: "Add a visible skip-to-content link at the very top of the page that anchors directly to the <main> element."
  },
  "nested-interactive": {
    category: "Keyboard",
    wcag: "4.1.2 Name, Role, Value",
    level: "A",
    disability: "Motor, Visual",
    whyItMatters: "Nesting interactive controls (like a button inside a link) creates conflicting keyboard events and screen reader errors.",
    recommendation: "Separate nested interactive controls into distinct, non-overlapping elements."
  },
  "scrollable-region-focusable": {
    category: "Keyboard",
    wcag: "2.1.1 Keyboard",
    level: "A",
    disability: "Motor",
    whyItMatters: "Scrollable content areas must be reachable via keyboard so users who do not use a mouse can scroll through the content.",
    recommendation: "Add tabindex=\"0\" and an accessible name to any scrollable element."
  },

  // ─── STRUCTURE ───
  "document-title": {
    category: "Structure",
    wcag: "2.4.2 Page Titled",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "The <title> element is the very first thing announced by screen readers and appears in browser tabs/history. Without it, users cannot distinguish pages.",
    recommendation: "Provide a descriptive, unique <title> within the <head> element (e.g. 'Page Name | Site Title')."
  },
  "html-has-lang": {
    category: "Structure",
    wcag: "3.1.1 Language of Page",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "Without a lang attribute, screen readers cannot switch to the correct language pronunciation rules and accent synthesizer.",
    recommendation: "Add a valid lang attribute to the root <html> tag (e.g. <html lang=\"en\">)."
  },
  "html-lang-valid": {
    category: "Structure",
    wcag: "3.1.1 Language of Page",
    level: "A",
    disability: "Visual, Cognitive",
    whyItMatters: "Invalid language codes cause synthetic speech engines to fail or choose an incorrect dictionary.",
    recommendation: "Use standard BCP 47 language subtag codes (e.g. 'en', 'es', 'fr', 'de')."
  },
  "duplicate-id": {
    category: "Structure",
    wcag: "4.1.1 Parsing (Obsolete) / 1.3.1 Info and Relationships",
    level: "A",
    disability: "Visual, Motor",
    whyItMatters: "Duplicate id values cause assistive technology bindings (such as aria-labelledby or label for) to reference the wrong element.",
    recommendation: "Ensure every id attribute on the page is globally unique."
  },
  "duplicate-id-active": {
    category: "Structure",
    wcag: "4.1.1 Parsing",
    level: "A",
    disability: "Visual, Motor",
    whyItMatters: "Duplicate IDs on active, focusable elements disrupt script targeting and accessibility tree navigation.",
    recommendation: "Make all active element IDs unique across the document."
  },
  "landmark-one-main": {
    category: "Structure",
    wcag: "1.3.1 Info and Relationships",
    level: "A",
    disability: "Visual, Motor",
    whyItMatters: "A single <main> landmark allows screen reader users to jump straight to primary content with one keypress.",
    recommendation: "Designate the primary content container with <main> or role=\"main\". Avoid having more than one top-level main landmark."
  },
  "region": {
    category: "Structure",
    wcag: "1.3.1 Info and Relationships",
    level: "A",
    disability: "Visual",
    whyItMatters: "Important sections of a page should have landmark roles with accessible names so users can navigate by regions.",
    recommendation: "Ensure all significant page sections are wrapped in landmark elements (<header>, <nav>, <main>, <footer>, <aside>)."
  },

  // ─── TABLES ───
  "th-has-data-cells": {
    category: "Tables",
    wcag: "1.3.1 Info and Relationships",
    level: "A",
    disability: "Visual",
    whyItMatters: "Table headers (<th>) without associated data cells confuse users relying on row/column coordinates to understand tabular data.",
    recommendation: "Ensure every <th> element corresponds to one or more <td> data cells."
  },
  "td-headers-attr": {
    category: "Tables",
    wcag: "1.3.1 Info and Relationships",
    level: "A",
    disability: "Visual",
    whyItMatters: "When table cells use the headers attribute, all referenced IDs must exist to establish correct coordinate headers.",
    recommendation: "Ensure all IDs referenced in td[headers] attributes exist within the same table."
  },
  "table-duplicate-name": {
    category: "Tables",
    wcag: "1.3.1 Info and Relationships",
    level: "A",
    disability: "Visual",
    whyItMatters: "Providing both a caption and summary with identical text causes screen readers to announce the title twice.",
    recommendation: "Use either <caption> or aria-label for the table title, avoiding identical redundant text."
  },

  // ─── MEDIA ───
  "audio-caption": {
    category: "Media",
    wcag: "1.2.1 Audio-only and Video-only (Prerecorded)",
    level: "A",
    disability: "Auditory",
    whyItMatters: "Deaf or hard-of-hearing users cannot access audio-only media without a text transcript.",
    recommendation: "Provide a text transcript alongside the audio element."
  },
  "video-caption": {
    category: "Media",
    wcag: "1.2.2 Captions (Prerecorded)",
    level: "A",
    disability: "Auditory",
    whyItMatters: "Users with hearing impairments rely on synchronized captions to understand dialogue and audio cues in video.",
    recommendation: "Add a <track kind=\"captions\"> element to the <video> tag with accurate, synchronized captioning."
  },
  "video-description": {
    category: "Media",
    wcag: "1.2.5 Audio Description (Prerecorded)",
    level: "AA",
    disability: "Visual",
    whyItMatters: "Blind users cannot see visual actions in videos unless an audio description track or descriptive transcript is provided.",
    recommendation: "Provide audio descriptions or an integrated video transcript explaining visual action."
  },
  "meta-viewport": {
    category: "Structure",
    wcag: "1.4.4 Resize Text",
    level: "AA",
    disability: "Visual (Low vision, Elderly)",
    whyItMatters: "Disabling zoom (maximum-scale=1.0 or user-scalable=no) prevents visually impaired users from enlarging text on mobile devices.",
    recommendation: "Remove user-scalable=no and maximum-scale=1.0 from the <meta name=\"viewport\"> tag."
  }
};

/**
 * Fallback metadata generator for axe rules not explicitly listed.
 */
export function getRuleMetadata(ruleId, axeTags = []) {
  if (RULE_METADATA[ruleId]) {
    return RULE_METADATA[ruleId];
  }

  // Derive WCAG level and criterion from axe tags
  let wcag = "WCAG 2.1 Best Practice";
  let level = "AA";

  for (const tag of axeTags) {
    if (tag === "wcag2a" || tag === "wcag21a") level = "A";
    else if (tag === "wcag2aa" || tag === "wcag21aa" || tag === "wcag22aa") level = "AA";
    else if (tag === "wcag2aaa") level = "AAA";

    const match = tag.match(/wcag(\d)(\d+)/);
    if (match) {
      wcag = `WCAG ${match[1]}.${match[2].split("").join(".")}`;
    }
  }

  // Derive category heuristically from ruleId
  let category = "Other";
  let disability = "Visual, Cognitive";

  if (/^image|^alt|^svg/.test(ruleId)) {
    category = "Images";
    disability = "Visual";
  } else if (/^link/.test(ruleId)) {
    category = "Links";
    disability = "Visual, Cognitive";
  } else if (/^button/.test(ruleId)) {
    category = "Buttons";
    disability = "Visual, Motor";
  } else if (/^label|^form|^select|^autocomplete|^input/.test(ruleId)) {
    category = "Forms";
    disability = "Visual, Cognitive";
  } else if (/^heading|^p-as-heading/.test(ruleId)) {
    category = "Headings";
    disability = "Visual, Cognitive";
  } else if (/^aria/.test(ruleId)) {
    category = "ARIA";
    disability = "Visual";
  } else if (/contrast|color/.test(ruleId)) {
    category = "Color & Contrast";
    disability = "Visual";
  } else if (/keyboard|tabindex|focus|bypass|accesskey/.test(ruleId)) {
    category = "Keyboard";
    disability = "Motor, Visual";
  } else if (/table|th-|td-/.test(ruleId)) {
    category = "Tables";
    disability = "Visual";
  } else if (/audio|video|media/.test(ruleId)) {
    category = "Media";
    disability = "Auditory, Visual";
  } else if (/landmark|html|document|region|duplicate-id/.test(ruleId)) {
    category = "Structure";
    disability = "Visual, Motor";
  }

  return {
    category,
    wcag,
    level,
    disability,
    whyItMatters: "Compliance with this rule ensures content is perceivable, operable, and understandable for users with assistive technologies.",
    recommendation: "Review the affected element and follow standard WCAG recommendations for this criterion."
  };
}

/**
 * Enriches raw Axe-Core results into structured Skynet-style dashboard data.
 * @param {object} axeResults 
 * @param {string} targetUrl 
 * @param {string} pageTitle 
 */
export function enrichAxeResults(axeResults, targetUrl, pageTitle) {
  const violations = axeResults.violations || [];
  const passes = axeResults.passes || [];
  const incomplete = axeResults.incomplete || [];

  const items = [];
  const categoriesMap = {};

  const initCat = (name) => {
    if (!categoriesMap[name]) {
      categoriesMap[name] = { total: 0, passed: 0, failed: 0, warnings: 0, manualReview: 0 };
    }
  };

  // Standard categories
  [
    "Images", "Links", "Buttons", "Forms", "Headings", "ARIA",
    "Color & Contrast", "Keyboard", "Structure", "Tables", "Media", "Other"
  ].forEach(initCat);

  // 1. Process Violations (Fail)
  violations.forEach((rule, idx) => {
    const meta = getRuleMetadata(rule.id, rule.tags);
    initCat(meta.category);

    const occurrences = (rule.nodes || []).length;
    const firstNode = rule.nodes && rule.nodes[0] ? rule.nodes[0] : {};
    const selector = firstNode.target ? firstNode.target.join(" > ") : "";
    const htmlSnippet = firstNode.html || "";
    const failureSummary = firstNode.failureSummary || rule.help;

    // Severity mapping (Axe uses minor, moderate, serious, critical)
    const severityRaw = (rule.impact || "moderate").toLowerCase();
    const severity = severityRaw.charAt(0).toUpperCase() + severityRaw.slice(1);

    categoriesMap[meta.category].failed += 1;
    categoriesMap[meta.category].total += 1;

    items.push({
      id: `fail-${rule.id}-${idx}`,
      ruleId: rule.id,
      issue: rule.help || rule.id,
      status: "Fail",
      severity,
      wcag: meta.wcag,
      level: meta.level,
      disability: meta.disability,
      category: meta.category,
      description: rule.description || rule.help,
      whyItMatters: meta.whyItMatters,
      element: selector || "N/A",
      htmlSnippet,
      recommendation: meta.recommendation,
      failureSummary,
      occurrences: Math.max(1, occurrences),
      nodes: (rule.nodes || []).slice(0, 10).map(n => ({
        target: n.target ? n.target.join(" > ") : "",
        html: n.html || "",
        summary: n.failureSummary || ""
      })),
      helpUrl: rule.helpUrl || `https://dequeuniversity.com/rules/axe/4.10/${rule.id}`
    });
  });

  // 2. Process Incomplete (Warnings / Manual Review)
  incomplete.forEach((rule, idx) => {
    const meta = getRuleMetadata(rule.id, rule.tags);
    initCat(meta.category);

    const occurrences = (rule.nodes || []).length;
    const firstNode = rule.nodes && rule.nodes[0] ? rule.nodes[0] : {};
    const selector = firstNode.target ? firstNode.target.join(" > ") : "";
    const htmlSnippet = firstNode.html || "";

    categoriesMap[meta.category].manualReview += 1;
    categoriesMap[meta.category].total += 1;

    items.push({
      id: `review-${rule.id}-${idx}`,
      ruleId: rule.id,
      issue: rule.help || rule.id,
      status: "Manual Review",
      severity: "Moderate",
      wcag: meta.wcag,
      level: meta.level,
      disability: meta.disability,
      category: meta.category,
      description: `Automated test was unable to determine status definitively: ${rule.description}`,
      whyItMatters: meta.whyItMatters,
      element: selector || "N/A",
      htmlSnippet,
      recommendation: `Manual verification required: ${meta.recommendation}`,
      failureSummary: "Automated scanner encountered ambiguous context (e.g. background image, complex DOM) and requires human evaluation.",
      occurrences: Math.max(1, occurrences),
      nodes: (rule.nodes || []).slice(0, 5).map(n => ({
        target: n.target ? n.target.join(" > ") : "",
        html: n.html || "",
        summary: n.failureSummary || ""
      })),
      helpUrl: rule.helpUrl || ""
    });
  });

  // 3. Process Passes (Passed checks)
  passes.forEach((rule, idx) => {
    const meta = getRuleMetadata(rule.id, rule.tags);
    initCat(meta.category);

    categoriesMap[meta.category].passed += 1;
    categoriesMap[meta.category].total += 1;

    items.push({
      id: `pass-${rule.id}-${idx}`,
      ruleId: rule.id,
      issue: rule.help || rule.id,
      status: "Pass",
      severity: "Minor",
      wcag: meta.wcag,
      level: meta.level,
      disability: meta.disability,
      category: meta.category,
      description: rule.description || rule.help,
      whyItMatters: meta.whyItMatters,
      element: "Compliant element(s)",
      htmlSnippet: "",
      recommendation: "Passed all automated criteria.",
      failureSummary: "",
      occurrences: (rule.nodes || []).length || 1,
      nodes: [],
      helpUrl: rule.helpUrl || ""
    });
  });

  // Calculate Skynet-inspired Accessibility Score (0 - 100)
  // Penalties weighted by severity
  let penalty = 0;
  let criticalCount = 0;
  let seriousCount = 0;
  let moderateCount = 0;
  let minorCount = 0;

  violations.forEach(v => {
    const sev = (v.impact || "moderate").toLowerCase();
    if (sev === "critical") {
      penalty += 6;
      criticalCount++;
    } else if (sev === "serious") {
      penalty += 4;
      seriousCount++;
    } else if (sev === "moderate") {
      penalty += 2;
      moderateCount++;
    } else {
      penalty += 1;
      minorCount++;
    }
  });

  // Incomplete items minor penalty
  penalty += incomplete.length * 0.5;

  const rawScore = Math.max(0, Math.min(100, Math.round(100 - penalty)));

  // Standard manual review checklist for WCAG criteria that cannot be automated
  const manualReviewItems = [
    {
      title: "Audio & Video Captions & Transcripts Accuracy",
      wcag: "1.2.2 Captions (Prerecorded) / 1.2.3 Audio Description",
      level: "A / AA",
      category: "Media",
      disability: "Auditory, Visual",
      description: "Automated tools can detect track tags, but human review is required to verify that captions are synchronous, accurate, and include non-speech sound effects.",
      testMethod: "Play each video on the page and verify that closed captions faithfully transcribe spoken dialogue and significant sounds."
    },
    {
      title: "Reading & Tab Order Logical Flow",
      wcag: "1.3.2 Meaningful Sequence / 2.4.3 Focus Order",
      level: "A",
      category: "Keyboard",
      disability: "Motor, Cognitive",
      description: "Ensure the visual focus indicator moves in an intuitive order (top-to-bottom, left-to-right) matching the visual layout when using Tab and Shift+Tab.",
      testMethod: "Unplug your mouse and navigate the page using only Tab, Shift+Tab, Enter, and Spacebar."
    },
    {
      title: "Meaningful Alternative Text Context",
      wcag: "1.1.1 Non-text Content",
      level: "A",
      category: "Images",
      disability: "Visual",
      description: "Automated checks confirm alt attributes exist, but only human judgment can verify whether the text accurately describes the image's context and meaning.",
      testMethod: "Inspect images to ensure alt text conveys the true informative intent rather than generic filenames or repetitive titles."
    },
    {
      title: "Color as Sole Meaning / Differentiator",
      wcag: "1.4.1 Use of Color",
      level: "A",
      category: "Color & Contrast",
      disability: "Visual (Color blindness)",
      description: "Ensure information (such as error states, charts, or required fields) is communicated with text or icons, not color alone.",
      testMethod: "View the page in grayscale or test with high-contrast mode enabled."
    },
    {
      title: "Keyboard Traps & Modal Dialog Focus Trapping",
      wcag: "2.1.2 No Keyboard Trap",
      level: "A",
      category: "Keyboard",
      disability: "Motor",
      description: "Ensure modal windows, popups, and dropdowns properly trap focus while open, and release focus back to the triggering element when closed via Escape.",
      testMethod: "Trigger any interactive modal dialog and verify you can close it with Esc without getting stuck."
    }
  ];

  return {
    url: targetUrl,
    pageTitle: pageTitle || "Webpage",
    timestamp: new Date().toISOString(),
    score: rawScore,
    complianceStatus: rawScore >= 90 ? "High Compliance (Automated)" : (rawScore >= 70 ? "Needs Improvement" : "Critical Non-Compliance"),
    summary: {
      totalChecks: items.length,
      passed: passes.length,
      failed: violations.length,
      warnings: incomplete.length,
      manualReview: manualReviewItems.length + incomplete.length,
      critical: criticalCount,
      serious: seriousCount,
      moderate: moderateCount,
      minor: minorCount
    },
    categories: categoriesMap,
    items,
    manualReviewItems
  };
}
