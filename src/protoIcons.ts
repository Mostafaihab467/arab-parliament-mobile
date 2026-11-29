/** Twemoji PNGs — same glyphs as member_app_prototype.html (emoji → 72px PNG). */
export const protoIcons = {
  navCalendar: require('../assets/icons/nav-calendar.png'),
  navMicrophone: require('../assets/icons/nav-microphone.png'),
  navBallot: require('../assets/icons/nav-ballot.png'),
  floorMicrophone: require('../assets/icons/floor-microphone.png'),
  floorScales: require('../assets/icons/floor-scales.png'),
  docPage: require('../assets/icons/doc-page.png'),
  voteLock: require('../assets/icons/vote-lock.png'),
} as const;

export type ProtoIconKey = keyof typeof protoIcons;