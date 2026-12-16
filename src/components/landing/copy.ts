export const copy = {
  brand: "devhabit",
  title: "DevHabit — a little city, built together",
  description:
    "Explore your team's project as a living city. Meet the builders, replay activity, and try a different way of working.",
  login: "Log in",
  skip: "Skip to content",
  headline: ["A little code.", "A whole city."],
  subtitle:
    "See your team's code come alive as a city. Meet the people who build it, watch ideas move, and explore what happens next.",
  enter: "Enter the City",
  entering: "On our way…",
  show: "Start Show Mode",
  showHint: "The guided tour begins after 20 seconds of quiet.",
  activity: "Activity at a glance",
  cityNote: "Built together. A city for everyone to explore.",
  scene: "A city skyline representing project activity",
  staticView: "Use static skyline",
  animatedView: "Use animated skyline",
  staticNotice: "Static skyline · lighter on your device",
  motionOff: "Pause animations",
  motionOn: "Resume animations",
  stats: [
    { value: "1,284", label: "commits", icon: "commits" },
    { value: "38", label: "bugs fixed", icon: "bugs" },
    { value: "14", label: "streak days", icon: "streak" },
  ],
  explore: "One project. Three ways to explore.",
  exploreBody: "You don't need to read code to see the bigger picture.",
  features: [
    {
      id: "city",
      title: "Explore the city",
      body: "Every building is a part of the project. Take a closer look to discover what's changing.",
      label: "A home for every idea",
    },
    {
      id: "team",
      title: "Meet the builders",
      body: "Five real people, one shared project. Follow their little citizens through the streets.",
      label: "Built together",
    },
    {
      id: "whatif",
      title: "Ask “what if?”",
      body: "Smaller changes? More buddy checks? Move a slider and see how teamwork could change.",
      label: "Try a different tomorrow",
    },
  ],
  finalTitle: "Come on in. There's a place for you.",
  finalBody: "Take a walk, follow an idea, and see what we built together.",
  footer: "Made by five builders. Open to curious minds.",
  footerEventName: "Project Showcase",
  repoUrl: "https://github.com/Ye-Thihaa/DevHabit",
  github: "View on GitHub",
  qrAlt: "QR code linking to the DevHabit GitHub repository",
  qrCaption: "Take the project with you",
  problem: {
    title: "Same project. A clearer picture.",
    body: "A list tells you the numbers. A city helps you see how the pieces fit together.",
    before: "A table of numbers",
    after: "A place you can explore",
    headings: ["Project part", "Changes", "Checks"],
    rows: [
      ["Sign-in", "240", "72%"],
      ["Dashboard", "180", "86%"],
      ["Connections", "320", "64%"],
    ],
    beforeNote: "Useful details, but the bigger picture takes a little searching.",
    afterNote: "Buildings turn those patterns into places. Exact numbers are always a click away.",
  },
  how: {
    title: "Start exploring in three small steps.",
    steps: [
      {
        title: "Step inside",
        body: "Open the city and choose a building. Every one represents a part of the project.",
      },
      {
        title: "Find your people",
        body: "Meet our five builders and follow their citizens from one neighborhood to another.",
      },
      {
        title: "Try a new idea",
        body: "Replay a week or visit the what-if playground. See how a different way of working could look.",
      },
    ],
  },
  mini: {
    title: "A small change. A different skyline.",
    body: "Move the slider to grow this little city. In the full view, choose a building to discover the story behind it.",
    slider: "Activity level",
    low: "Quiet",
    high: "Busy",
    enter: "Enter the full city",
    scene: "Interactive city preview; building heights follow the activity slider",
    fallback: "Static view · the slider still works",
    values: "%",
  },
  team: {
    title: "Five builders. One shared city.",
    body: "Meet the people behind DevHabit. Tap a portrait to say hello, or open their GitHub profile.",
    wave: "Say hello to",
    profile: "GitHub profile",
    fallback: "Building something together.",
    lines: {
      "Ye-Thihaa": "Come explore the bigger picture.",
      Khant919: "Every small idea has a place here.",
      thinthu: "Follow a new path through the project.",
      "theYE-8266-viren-Nai": "See how our project parts connect.",
      "M-T-K0": "A shared city starts with teamwork.",
    } as Record<string, string>,
  },
  stack: {
    title: "The tools behind the city.",
    body: "A few building blocks that bring DevHabit to life.",
    items: [
      "React",
      "TypeScript",
      "TanStack Start",
      "Convex",
      "Three.js",
      "Tailwind CSS",
      "Vercel",
    ],
  },
  roadmap: {
    title: "Next on our map.",
    body: "Ideas for future versions, shaped by what our visitors and teammates need.",
    status: "Planned",
    items: [
      {
        title: "Connect more of the real project",
        body: "Bring measured module activity into the city view.",
      },
      {
        title: "Let live events tell the story",
        body: "Connect verified GitHub events to deliveries and buddy checks.",
      },
      {
        title: "Make room for more projects",
        body: "Explore different repositories and their neighborhoods.",
      },
      {
        title: "Keep the city welcoming",
        body: "Refine mobile controls, accessibility, and performance on smaller devices.",
      },
    ],
  },
  faq: {
    title: "A few things you might be wondering.",
    items: [
      {
        question: "Do I need to know how to code?",
        answer:
          "No. Buildings, people, and plain-language labels help you explore. Start with a building, follow a citizen, or try a slider.",
      },
      {
        question: "What do the buildings mean?",
        answer:
          "Each building represents a project part. Its size and color follow the metric you choose. Open the detail panel for exact values; a taller building does not mean better work.",
      },
      {
        question: "Does this rank the team?",
        answer:
          "No. The city is about project parts and collaboration. People provide context, and shared challenges celebrate teamwork rather than personal scores.",
      },
      {
        question: "Can I explore on my phone?",
        answer:
          "Yes. Use the touch controls and project-part picker. A lighter static skyline is available for slower devices, and reduced-motion preferences are respected.",
      },
    ],
  },
} as const;
