const PRIME_A = 0x01000193;
const PRIME_B = 0x5bd1e995;
const START_A = 0x811c9dc5;
const START_B = 0x2f0b4c47;
/** Bits of the second half that still fit into a whole number. */
const LOW_BITS = 26;
const LOW = 2 ** LOW_BITS;
const DROPPED = 32 - LOW_BITS;

/** Folds whole numbers into one of 52 bits. Two different lists almost never give the same one. */
export class Hash {
  private a = START_A;
  private b = START_B;

  start(): this {
    this.a = START_A;
    this.b = START_B;
    return this;
  }

  add(value: number): this {
    this.a = Math.imul(this.a ^ value, PRIME_A);
    this.a ^= this.a >>> 13;
    this.b = Math.imul(this.b ^ value, PRIME_B);
    this.b ^= this.b >>> 15;
    return this;
  }

  get value(): number {
    return (this.a >>> DROPPED) * LOW + (this.b >>> DROPPED);
  }
}

/** A whole number for a text. */
export function hashText(text: string): number {
  let hash = START_A;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), PRIME_A);
  return hash | 0;
}
