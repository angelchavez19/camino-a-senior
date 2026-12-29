export default defineAppConfig({
  ui: {
    colors: {
      primary: "amber",
      neutral: "zinc",
    },
    header: {
      slots: {
        root: "bg-(--ui-bg)/85 backdrop-blur-md border-b border-(--ui-border)",
      },
    },
    blogPost: {
      slots: {
        root: "bg-(--ui-bg-elevated) border border-(--ui-border) hover:border-[#DCA006]/55 rounded-2xl transition-colors",
      },
    },
  },
});
