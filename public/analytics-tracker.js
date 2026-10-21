/**
 * SiteAuditor 360 — Universal Google Analytics 4 Click Interaction Tracker
 * Automatically tracks every button and link click to Google Analytics (gtag.js: G-RJS738Q9N9)
 */
(function() {
  'use strict';

  if (typeof window === 'undefined') return;

  var lastClickTime = 0;
  var lastClickTarget = null;

  function getCleanText(el) {
    if (!el) return '';
    var text = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
    if (!text || text.length === 0) {
      text = el.getAttribute('aria-label') ||
             el.getAttribute('title') ||
             el.getAttribute('data-action') ||
             el.getAttribute('id') ||
             el.getAttribute('name') ||
             (el.querySelector && el.querySelector('svg title') ? el.querySelector('svg title').textContent : '') ||
             (el.href ? el.href : (el.tagName ? el.tagName.toLowerCase() : ''));
    }
    return String(text).substring(0, 100);
  }

  function getInteractionCategory(el, isLink, isOutbound, id, classes) {
    if (classes.includes('theme-toggle-btn') || id === 'themeToggleBtn') {
      return 'toggle_theme';
    }
    if (classes.includes('nav-tab')) {
      return 'change_tab';
    }
    if (id.includes('RunBtn') || id.includes('runBtn') || classes.includes('btn-run') || classes.includes('btn-primary')) {
      return 'run_audit';
    }
    if (classes.includes('btn-stop') || id.includes('StopBtn') || id.includes('stopBtn')) {
      return 'stop_audit';
    }
    if (classes.includes('export') || classes.includes('download') || id.includes('export') || id.includes('Csv') || id.includes('Pdf')) {
      return 'export_report';
    }
    if (classes.includes('copy') || id.includes('copy')) {
      return 'copy_clipboard';
    }
    if (classes.includes('filter') || classes.includes('pill') || classes.includes('chip') || classes.includes('wave-item')) {
      return 'filter_diagnostics';
    }
    if (isLink) {
      if (isOutbound) return 'external_link';
      if (el.getAttribute('href') && el.getAttribute('href').endsWith('.pdf')) return 'download_pdf';
      return 'internal_navigation';
    }
    return 'ui_click';
  }

  function getActiveModule() {
    try {
      var activeTab = document.querySelector('.nav-tab.active');
      if (activeTab) {
        return activeTab.id ? activeTab.id.replace(/^tab/, '').toLowerCase() : activeTab.innerText.trim();
      }
      var activeView = document.querySelector('.tab-tool-view:not(.hidden)');
      if (activeView) {
        return activeView.id ? activeView.id.replace(/View$/, '').toLowerCase() : '';
      }
    } catch (_) {}
    return '';
  }

  document.addEventListener('click', function onGlobalClick(e) {
    try {
      var now = Date.now();
      var target = e.target;
      if (!target || !target.closest) return;

      var el = target.closest(
        'button, a, input[type="button"], input[type="submit"], input[type="reset"], [role="button"], .nav-tab, .test-chip, .a11y-filter-pill, .a11y-action-btn, .wave-item, summary, [data-track-click]'
      );

      if (!el) {
        // Fallback for direct interactive clicks
        if (target.tagName && ['BUTTON', 'A', 'SUMMARY'].includes(target.tagName)) {
          el = target;
        } else if (target.onclick || target.getAttribute('role') === 'button') {
          el = target;
        } else {
          return;
        }
      }

      // Avoid double logging on rapid duplicate bubbles
      if (el === lastClickTarget && (now - lastClickTime) < 60) return;
      lastClickTime = now;
      lastClickTarget = el;

      var tagName = el.tagName ? el.tagName.toLowerCase() : 'element';
      var isLink = tagName === 'a' || Boolean(el.href);
      var text = getCleanText(el);
      var id = el.id || '';
      var classes = typeof el.className === 'string' ? el.className : '';
      var linkUrl = el.href || el.getAttribute('data-href') || '';
      var linkDomain = '';
      var isOutbound = false;

      if (linkUrl) {
        try {
          var parsed = new URL(linkUrl, window.location.href);
          linkDomain = parsed.hostname;
          isOutbound = parsed.hostname !== window.location.hostname && (parsed.protocol === 'http:' || parsed.protocol === 'https:');
        } catch (_) {}
      }

      var activeModule = getActiveModule();
      var closestSection = el.closest('section, header, footer, nav, .dashboard-tabs-bar, .modal-glass, .modal-content');
      var sectionName = closestSection ? (closestSection.id || closestSection.className.split(' ')[0]) : '';
      var category = getInteractionCategory(el, isLink, isOutbound, id, classes);

      var isDebug = window.location.search.indexOf('debug') !== -1 ||
                    window.location.hostname === 'localhost' ||
                    window.location.hostname === '127.0.0.1';

      var eventData = {
        event_category: 'user_engagement',
        interaction_type: category,
        element_tag: tagName,
        element_text: text,
        click_text: text,
        click_url: linkUrl || undefined,
        click_id: id || undefined,
        click_classes: classes.substring(0, 100) || undefined,
        link_url: isLink ? linkUrl : undefined,
        link_domain: isLink ? linkDomain : undefined,
        link_text: isLink ? text : undefined,
        link_id: isLink ? (id || undefined) : undefined,
        link_classes: isLink ? (classes.substring(0, 100) || undefined) : undefined,
        button_text: !isLink ? text : undefined,
        button_id: !isLink ? (id || undefined) : undefined,
        outbound: isOutbound,
        active_module: activeModule || undefined,
        section_name: sectionName || undefined,
        page_location: window.location.href,
        page_title: document.title,
        viewport_width: window.innerWidth
      };

      if (isDebug) {
        eventData.debug_mode = true;
      }

      // 1. Dispatch custom click events to Google Analytics via gtag
      if (typeof window.gtag === 'function') {
        // Consolidated click event
        window.gtag('event', 'click_interaction', eventData);

        // Dedicated link or button event for instant filtering in GA4 Reports
        if (isLink) {
          window.gtag('event', 'link_click', {
            link_text: text,
            link_url: linkUrl,
            link_domain: linkDomain,
            link_id: id || undefined,
            link_classes: classes.substring(0, 100) || undefined,
            outbound: isOutbound,
            active_module: activeModule || undefined,
            section_name: sectionName || undefined,
            debug_mode: isDebug ? true : undefined
          });

          // Standard GA4 outbound link event
          if (isOutbound) {
            window.gtag('event', 'click', {
              link_url: linkUrl,
              link_domain: linkDomain,
              link_text: text,
              outbound: true,
              debug_mode: isDebug ? true : undefined
            });
          }
        } else {
          window.gtag('event', 'button_click', {
            button_text: text,
            button_id: id || undefined,
            button_classes: classes.substring(0, 100) || undefined,
            interaction_type: category,
            active_module: activeModule || undefined,
            section_name: sectionName || undefined,
            debug_mode: isDebug ? true : undefined
          });
        }
      }

      // 2. Dispatch to Google Tag Manager dataLayer
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: isLink ? 'link_click' : 'button_click',
        click_type: isLink ? 'link' : 'button',
        click_text: text,
        click_url: linkUrl || '',
        click_id: id || '',
        click_details: eventData,
        timestamp: now
      });

      if (isDebug && typeof console !== 'undefined' && console.log) {
        console.log('[GA4 Tracker] Tracked ' + (isLink ? 'link_click' : 'button_click') + ':', eventData);
      }

    } catch (err) {
      // Passive error suppression to never interfere with UI
    }
  }, { capture: true, passive: true });
})();
