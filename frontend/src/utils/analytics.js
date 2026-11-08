// PostHog Analytics Setup and Utilities
//
// posthog-js (incl. session recording) is ~150KB+ of JS. It is loaded with a
// dynamic import AFTER the page has finished loading and the browser is idle,
// so it never competes with first paint / data fetches (a big win on mobile).
// Events fired before it is ready are queued and flushed once it loads.

let ph = null; // the posthog instance once loaded
let loadStarted = false;
let queue = [];
const MAX_QUEUE = 50;

const flushQueue = () => {
  const pending = queue;
  queue = [];
  pending.forEach((fn) => {
    try {
      fn(ph);
    } catch {
      // analytics must never break the app
    }
  });
};

// Run `fn(posthog)` now if loaded, otherwise queue it (bounded) until it is.
const withPostHog = (fn) => {
  if (ph) {
    try {
      fn(ph);
    } catch {
      // analytics must never break the app
    }
  } else if (loadStarted && queue.length < MAX_QUEUE) {
    queue.push(fn);
  }
};

const loadPostHog = async (apiKey, host) => {
  try {
    const { default: posthog } = await import('posthog-js');
    posthog.init(apiKey, {
      api_host: host,
      // Enable session recordings
      session_recording: {
        recordCrossOriginIframes: false,
        maskAllInputs: true, // Privacy: mask all input fields
        maskTextSelector: '.sensitive', // Add 'sensitive' class to mask specific elements
      },
      // Automatically capture pageviews and clicks
      capture_pageview: true,
      capture_pageleave: true,
      autocapture: true,
    });
    ph = posthog;
    flushQueue();
  } catch (err) {
    queue = [];
    console.warn('PostHog failed to load:', err);
  }
};

// Initialize PostHog (call this once in your app). Non-blocking.
export const initAnalytics = () => {
  const apiKey = import.meta.env.VITE_POSTHOG_API_KEY;
  const host = import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com';

  if (!apiKey) {
    console.warn('PostHog API key not found. Analytics will not be tracked.');
    return;
  }
  if (loadStarted) return;
  loadStarted = true;

  const start = () => {
    const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1));
    idle(() => loadPostHog(apiKey, host), { timeout: 4000 });
  };

  if (document.readyState === 'complete') {
    start();
  } else {
    window.addEventListener('load', start, { once: true });
  }
};

// Custom event tracking helpers
export const analytics = {
  // Track page view (called automatically, but can be called manually)
  pageView: (pageName, properties = {}) => {
    withPostHog((p) => p.capture('$pageview', { page_name: pageName, ...properties }));
  },

  // Track when a filter is applied
  filterApplied: (filterType, filterValue, viewMode) => {
    withPostHog((p) =>
      p.capture('Filter Applied', {
        filter_type: filterType, // 'skill', 'sector', 'cohort', etc.
        filter_value: filterValue,
        view_mode: viewMode, // 'people' or 'projects'
      })
    );
  },

  // Track when a project is viewed
  projectViewed: (projectSlug, projectTitle, skills, sectors) => {
    withPostHog((p) =>
      p.capture('Project Viewed', {
        project_slug: projectSlug,
        project_title: projectTitle,
        skills: skills,
        sectors: sectors,
      })
    );
  },

  // Track when a person profile is viewed
  personViewed: (personSlug, personName, skills) => {
    withPostHog((p) =>
      p.capture('Person Viewed', {
        person_slug: personSlug,
        person_name: personName,
        skills: skills,
      })
    );
  },

  // Track navigation actions
  navigation: (action, from, to) => {
    withPostHog((p) =>
      p.capture('Navigation', {
        action: action, // 'next', 'previous', 'tab_switch', etc.
        from: from,
        to: to,
      })
    );
  },

  // Track when layout view changes
  layoutChanged: (newLayout, viewMode) => {
    withPostHog((p) =>
      p.capture('Layout Changed', {
        layout: newLayout, // 'grid' or 'list'
        view_mode: viewMode, // 'people' or 'projects'
      })
    );
  },

  // Track search queries
  searched: (query, viewMode, resultCount) => {
    withPostHog((p) =>
      p.capture('Search Performed', {
        query: query,
        view_mode: viewMode,
        result_count: resultCount,
      })
    );
  },

  // Track clicks on external links
  externalLinkClicked: (linkType, url, context) => {
    withPostHog((p) =>
      p.capture('External Link Clicked', {
        link_type: linkType, // 'github', 'live_url', 'linkedin', etc.
        url: url,
        context: context, // where the link was clicked from
      })
    );
  },

  // Track partner logo clicks
  partnerLogoClicked: (projectSlug, partnerName) => {
    withPostHog((p) =>
      p.capture('Partner Logo Clicked', {
        project_slug: projectSlug,
        partner_name: partnerName,
      })
    );
  },

  // Track video plays
  videoPlayed: (projectSlug, videoUrl) => {
    withPostHog((p) =>
      p.capture('Video Played', {
        project_slug: projectSlug,
        video_url: videoUrl,
      })
    );
  },

  // Generic custom event
  track: (eventName, properties = {}) => {
    withPostHog((p) => p.capture(eventName, properties));
  },

  // Identify a user (optional - for logged-in users)
  identify: (userId, userProperties = {}) => {
    withPostHog((p) => p.identify(userId, userProperties));
  },

  // Reset user identity (on logout)
  reset: () => {
    withPostHog((p) => p.reset());
  },
};

export default analytics;
