// Reusable Course Configuration, Story Event Interface & Teacher Control API
// Designed to be embedded in Database, Java, Python, Web, SE courses without hardcoding Lesson 24.

import type { CharacterId, Facing, Pt } from '../navigation/officeMap'

export type ActivityLevel = 'calm' | 'normal' | 'lively'

export interface CourseOfficeConfig {
  courseId: string
  lessonCode: string
  lessonTitle: string
  hero: 'chen' | 'tang'
  /** Staff currently on duty in the office */
  onDuty: CharacterId[]
  /** Staff on leave (seat remains empty; optional desk note/prop stays) */
  onLeave: CharacterId[]
  /** Staff allowed to leave their seats autonomously */
  canLeaveSeat: CharacterId[]
  /** Staff pinned to desk by an active story/ticket */
  ticketPinned: CharacterId[]
  /** Whether a formal story scene is currently active (suppresses ambient away-actions) */
  inStory: boolean
  /** Overall ambient office activity level */
  activityLevel: ActivityLevel
  /** Optional leave desk note (e.g. Lesson 24 Lu Gong sticky note) */
  leaveNotes?: Partial<Record<CharacterId, { title: string; lines: string[]; sign: string }>>
}

export const PRESET_NORMAL_OFFICE: CourseOfficeConfig = {
  courseId: 'database-principles',
  lessonCode: 'E09',
  lessonTitle: '常规办公 · 全员在岗',
  hero: 'chen',
  onDuty: ['chen', 'tang', 'lu', 'su', 'xu'],
  onLeave: [],
  canLeaveSeat: ['tang', 'lu', 'su', 'xu'],
  ticketPinned: ['chen'],
  inStory: false,
  activityLevel: 'normal',
}

export const PRESET_LESSON_24_LU_LEAVE: CourseOfficeConfig = {
  courseId: 'database-principles',
  lessonCode: 'E24',
  lessonTitle: '第 24 课 · 陆工休假的一天',
  hero: 'chen',
  onDuty: ['chen', 'tang', 'su', 'xu'],
  onLeave: ['lu'],
  canLeaveSeat: ['tang', 'su', 'xu'],
  ticketPinned: ['chen'],
  inStory: false,
  activityLevel: 'normal',
  leaveNotes: {
    lu: {
      title: '今天请假一天',
      lines: [
        '杯子别替我洗了，里面还有咖啡。',
        '值班手册在电脑上。备份做完，找人照着还原一遍。',
      ],
      sign: '陆沉 留',
    },
  },
}

export const PRESET_ALL_FREE_DEMO: CourseOfficeConfig = {
  courseId: 'demo',
  lessonCode: 'DEMO',
  lessonTitle: '自由生活演示 · 全员自主活动',
  hero: 'chen',
  onDuty: ['chen', 'tang', 'lu', 'su', 'xu'],
  onLeave: [],
  canLeaveSeat: ['chen', 'tang', 'lu', 'su', 'xu'],
  ticketPinned: [],
  inStory: false,
  activityLevel: 'lively',
}

export interface StoryDirective {
  id: CharacterId
  action: 'seat_work' | 'stand_at' | 'look_at_hero' | 'nod' | 'wave'
  pos?: Pt
  facing?: Facing
}

export interface OfficeEventCallbacks {
  onColleagueClick?: (id: CharacterId, wasWalking: boolean) => void
  onColleagueResume?: (id: CharacterId) => void
  onHeroMonitorClick?: (hero: 'chen' | 'tang', screenRect: DOMRect | null) => void
  onLeaveNoteClick?: (id: CharacterId) => void
  onStoryStateChange?: (inStory: boolean) => void
}

export interface TeacherControlState {
  /** F7 Quiet Mode: stops proactive interactions/away triggers, keeps teacher clickable control */
  quietMode: boolean
  /** F8 Full Pause: freezes all animation, walking, environment, timers; resumes without catching up */
  fullPaused: boolean
  /** Reduced motion: stops ambient motion & away walking while staying fully usable */
  reducedMotion: boolean
  /** Disable environment effects (clouds/light/plants/steam) independently */
  disableEnvironment: boolean
  /** Auto-paused because browser tab hidden or entered virtual computer */
  backgroundPaused: boolean
  /** Show name tags over characters */
  showNameTags: boolean
}
