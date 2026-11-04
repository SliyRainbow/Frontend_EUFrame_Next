/**
 * The user's own theme: the editor (colors, background, type and shape, sidebar and top bar, home page),
 * the Theme page in the account center, and the presets. Mirror of [zh-CN/theme](../zh-CN/theme.ts).
 */
export default {
  theme: {
    editor: {
      title: 'Customize theme',
      subtitle: 'Changes only what you see, live as you edit. Once saved it follows you to every device.',
      close: 'Close the theme editor',
      peek: 'See the page (hide the editor for now)',
      resume: 'Back to the theme editor',
      presets: 'Start from a preset (changes the looks, keeps your layout)',
      sections: 'Theme sections',
      tabs: {
        palette: 'Colors',
        background: 'Background',
        typography: 'Type',
        layout: 'Sidebar & top bar',
        home: 'Home'
      },
      moveUp: 'Move “{name}” up',
      moveDown: 'Move “{name}” down',
      show: 'Show “{name}”',
      reset: 'Reset to default',
      resetTitle: 'Go back to the site default?',
      resetMessage: 'Colors, background, type and layout all return to the site default. Nothing changes until you save, so you can still discard it.',
      discard: 'Discard changes',
      save: 'Save and use',
      saving: 'Saving…',
      saved: 'Theme saved',
      keepEditing: 'Keep editing',
      unsavedTitle: 'Not saved yet',
      unsavedMessage: 'These changes are not saved. If you discard them, the site goes back to how it looked.',
      fixShortcuts: 'A shortcut has a missing name or an address that is not on this site. Fix it before saving.'
    },
    presets: {
      site: 'Site default',
      bamboo: 'Bamboo',
      sakura: 'Sakura',
      ocean: 'Sea salt',
      sunset: 'Sunset',
      starry: 'Starry night',
      paper: 'Paper'
    },
    palette: {
      seeds: 'Main color',
      site: 'Site default colors',
      siteHint: 'Using the site default colors. Pick a color and the whole palette is derived from it.',
      primary: 'Main color',
      more: 'More colors and contrast',
      moreHint: 'Leave them empty to derive them from the main color. Whatever you pick, text keeps the same contrast as the site default.',
      secondary: 'Secondary color',
      tertiary: 'Accent color',
      neutral: 'Surface tint',
      auto: 'Auto',
      contrast: 'Contrast',
      contrasts: {
        STANDARD: 'Standard',
        MEDIUM: 'Higher',
        HIGH: 'Highest'
      },
      modes: {
        light: 'Light',
        dark: 'Dark'
      }
    },
    background: {
      style: 'Background',
      styles: {
        PLAIN: 'Plain',
        GRADIENT: 'Gradient',
        PATTERN: 'Pattern',
        IMAGE: 'Image'
      },
      gradientFrom: 'Start color',
      gradientTo: 'End color',
      gradientAngle: 'Direction',
      patterns: {
        DOTS: 'Dots',
        GRID: 'Grid',
        DIAGONAL: 'Stripes',
        WAVES: 'Waves',
        HEXAGONS: 'Hexagons',
        STARS: 'Stars',
        HEARTS: 'Hearts',
        CLOUDS: 'Clouds'
      },
      uploadImage: 'Upload a background image',
      replaceImage: 'Replace',
      uploading: 'Uploading…',
      uploadFailed: 'The image failed to upload',
      imageRejected: 'This image address cannot be used as a background. Please choose another image.',
      fit: 'How the image fills',
      fits: {
        COVER: 'Fill',
        CONTAIN: 'Fit',
        TILE: 'Tile'
      },
      position: 'Image position',
      positions: {
        TOP: 'Top',
        CENTER: 'Center',
        BOTTOM: 'Bottom'
      },
      showThrough: 'How much shows through',
      blur: 'Background blur',
      legibilityHint: 'Cards stay solid and show-through has a limit, so text on the page stays readable.'
    },
    typography: {
      font: 'Font',
      fonts: {
        DEFAULT: 'Site default',
        SYSTEM: 'System',
        SERIF: 'Serif',
        KAI: 'Kai',
        ROUNDED: 'Rounded',
        MONO: 'Monospace'
      },
      sample: 'Friendship is Magic',
      fontHint: 'Only fonts already installed on your device are used; nothing is downloaded. Missing fonts fall back to a similar one.',
      scale: 'Interface size',
      cornersLabel: 'Corners',
      corners: {
        SQUARE: 'Square',
        SMALL: 'Small',
        MEDIUM: 'Standard',
        LARGE: 'Large'
      }
    },
    sidebar: {
      entries: 'Sidebar entries (order and visibility)',
      collapsed: 'Start with the sidebar collapsed',
      shortcuts: 'My shortcuts',
      shortcutsHint: 'Put pages you visit often in the sidebar, up to {max}. Only pages on this site: open the page first, then use “Add the current page”.',
      shortcutsGroup: 'My shortcuts',
      shortcutLabel: 'Name',
      shortcutPath: 'Page address (starts with /)',
      shortcutIcon: 'Icon',
      labelProblem: 'A name is required, at most {max} characters',
      pathProblem: 'Only an address on this site, starting with /',
      removeShortcut: 'Remove this shortcut',
      addCurrentPage: 'Add the current page',
      addShortcut: 'Add manually',
      newShortcut: 'Shortcut',
      icons: {
        link: 'Link',
        star: 'Star',
        heart: 'Heart',
        bookmark: 'Bookmark',
        flame: 'Flame',
        sparkles: 'Sparkles',
        music: 'Music',
        video: 'Video',
        image: 'Image',
        book: 'Book',
        game: 'Game',
        chat: 'Discussion',
        users: 'People',
        search: 'Search'
      }
    },
    topbar: {
      title: 'Top bar buttons',
      actions: {
        checkIn: 'Check-in',
        cart: 'Cart',
        notifications: 'Notifications',
        upload: 'Upload'
      }
    },
    home: {
      hero: 'Banner',
      displays: {
        STANDARD: 'Standard',
        COMPACT: 'Compact',
        HIDDEN: 'Hidden'
      },
      heroImage: 'Change the banner image',
      heroDefaultImage: 'Use the default image',
      heroTitle: 'Banner title',
      heroSubtitle: 'Banner subtitle',
      feeds: 'Feed channels (order and visibility)',
      initialFeed: 'Open first',
      columns: 'Most columns per row on wide screens (fewer when narrower)',
      columnsOption: '{count} columns',
      visit: 'See it on the home page'
    },
    summary: {
      background: 'Background',
      font: 'Font',
      corners: 'Corners',
      scale: 'Interface size',
      layout: 'Layout',
      layoutDefault: 'Same as the site default',
      sidebarArranged: 'Sidebar rearranged ({hidden} hidden)',
      shortcuts: '{count} shortcuts',
      topbarHidden: '{count} top bar buttons hidden',
      heroChanged: 'Custom home banner',
      feedsArranged: 'Home channels rearranged',
      columns: 'Up to {count} columns per row'
    },
    page: {
      title: 'My theme',
      description: 'A site look only you see: colors, font, background, and how the sidebar, top bar and home page are arranged. Once saved, it is used on every device you sign in on; others still see your profile in the site default.',
      loadFailed: 'Your theme failed to load',
      empty: 'You have no theme yet, so the site looks like the default.',
      create: 'Make one',
      edit: 'Edit theme',
      inUse: 'In use',
      pausedState: 'Paused',
      pausedHint: 'Your settings are kept; the site looks like the default for now.',
      pause: 'Pause',
      resume: 'Use again',
      paused: 'Theme paused',
      resumed: 'Theme in use again',
      export: 'Export to a file',
      import: 'Import from a file',
      imported: 'Imported into the editor. It takes effect once you save.',
      importInvalid: 'This is not a usable theme file',
      remove: 'Delete theme',
      removeTitle: 'Delete your theme?',
      removeMessage: 'The site goes back to the default and the settings are not kept. Export them first if you may want them later.',
      removed: 'Theme deleted',
      safetyTitle: 'What a theme can change',
      safety: 'A theme is made of choices only: colors, fonts on your device, images you upload, page addresses on this site, and the order and visibility of entries. It cannot carry any code; imported files are checked item by item, and anything unrecognized is ignored.'
    }
  }
}
