export { default as OfficeStage } from './components/OfficeStage.vue'
export { default as ComputerReceiver } from './components/ComputerReceiver.vue'
export { OfficeMotionEngine, ALL_PEOPLE, DESK_OBSTACLES, isPointInsideDeskObstacle } from './engine/motionEngine.ts'
export {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  HERO_SCREENS,
  VISITOR_SLOT,
  RESTROOM_DOOR,
  COFFEE_BAR,
  SEATED_LAYERS,
  PERSON_MAP,
  getCoffeeRoute,
  getRestroomRoute,
} from './engine/routes.ts'
export type {
  HeroId,
  PersonId,
  ActorId,
  LifeActionKind,
  ActionPhase,
  PoseKind,
  Point2D,
  SpriteMeta,
  PersonMotionPack,
  SeatedLayerSpec,
  ActiveMotionState,
  OfficeRuntimeSnapshot,
} from './types/office.ts'
