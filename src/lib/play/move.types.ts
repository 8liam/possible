/** Controls held for a number of ticks. */
export interface Move<Input = unknown> {
  readonly input: Input;
  readonly ticks: number;
}
