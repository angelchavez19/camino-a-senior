export default defineAppConfig({
  ui: {
    colors: {
      primary: "amber",
      neutral: "zinc",
    },
    header: {
      slots: {
        root: "bg-(--ui-bg)/85 backdrop-blur-md border-b border-(--ui-border)",
        container: "flex items-center justify-between gap-2 sm:gap-3 h-full",
        left: "lg:flex-1 flex items-center gap-1.5 min-w-0",
        right: "flex items-center justify-end lg:flex-1 gap-1 sm:gap-1.5 shrink-0",
        title: "min-w-0 font-bold text-base sm:text-xl text-highlighted flex items-center gap-1.5",
      },
    },
    page: {
      slots: {
        root: "flex flex-col lg:grid lg:grid-cols-10 lg:gap-10 min-w-0 max-w-full",
        center: "lg:col-span-8 min-w-0",
      },
    },
    blogPost: {
      slots: {
        root: "bg-(--ui-bg-elevated) border border-(--ui-border) hover:border-[#DCA006]/55 rounded-2xl transition-colors",
      },
    },
    prose: {
      codeGroup: {
        slots: {
          root: "relative group *:not-first:my-0! *:not-first:static! my-5 max-w-full",
          list: "relative flex items-center gap-1 border border-muted bg-default border-b-0 rounded-t-md overflow-x-auto p-2 pe-12",
          trigger:
            "relative shrink-0 inline-flex items-center gap-1.5 text-default data-[state=active]:text-highlighted hover:bg-elevated/50 px-2.5 py-1.5 text-xs sm:text-sm rounded-md disabled:cursor-not-allowed disabled:opacity-75 outline-primary/25 focus-visible:outline-3 transition-colors",
        },
      },
      pre: {
        slots: {
          root: "relative my-5 group max-w-full",
          copy: "absolute top-[9px] end-[9px] z-10 bg-(--ui-bg-elevated) lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 transition",
        },
      },
    },
  },
});
