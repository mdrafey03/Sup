import { mover, type MoverProps } from './mover'
import { hourglass, thali, type HourglassProps, type ThaliProps } from './objects'

export { mountScene } from './engine'
export const SCENES = { hourglass, thali, mover }
export interface SceneProps {
  hourglass: HourglassProps
  thali: ThaliProps
  mover: MoverProps
}
