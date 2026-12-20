import { PlaneEvent, RETINA_DIM } from './planeWorld';

export interface BinaryCluster {
  symbol: string;
  /** Learned binary prototype in {0, 1}^25 */
  prototypeBits: Uint8Array;
  /** Primary active bit index (used only for motor-effector mapping & UI grid visualization) */
  motorCellHint: number;
  count: number;
}

export interface PlaneAtom {
  predicate: 'Resp' | 'Adj' | 'Flash0' | 'Flash1';
  args: string[];
  tick: number;
  source: 'passive' | 'mouse' | 'agent';
}

export interface PlaneCNSObservation {
  tick: number;
  source: 'passive' | 'mouse' | 'agent';
  inSymbol: string;
  outSymbol: string;
  atoms: PlaneAtom[];
  clusters: BinaryCluster[];
  splitEvent: { original: string; created: string } | null;
}

interface BitBufferEntry {
  tick: number;
  inBits: Uint8Array;
  outBits: Uint8Array;
  inSym: string;
  outSym: string;
  source: 'passive' | 'mouse' | 'agent';
}

function hammingDist(a: Uint8Array, b: Uint8Array): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) d++;
  }
  return d;
}

function primaryBitIndex(bits: Uint8Array): number {
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === 1) return i;
  }
  return 0;
}

/**
 * Discrete Binary Neural/Codec CNS:
 * Factors 25-bit binary retina patterns {0, 1}^25 into discrete symbolic clusters O0, O1, ...
 * Contains NO hardcoded spatial predicates (no LeftOf/Above/Near) and NO continuous coords.
 */
export class PlaneCNS {
  private clusters: BinaryCluster[] = [];
  private clusterMaxHamming: Map<string, number> = new Map();
  private baseMergeHamming = 1; // tolerates 1 noisy bit flip without creating duplicate clusters
  private buffer: BitBufferEntry[] = [];
  private symbolToCell: Map<string, number> = new Map();

  public setMergeHamming(h: number): void {
    this.baseMergeHamming = h;
  }

  private assignCluster(bits: Uint8Array): string {
    // Prefer exact match first
    for (const c of this.clusters) {
      if (hammingDist(bits, c.prototypeBits) === 0) {
        c.count++;
        return c.symbol;
      }
    }

    // Otherwise check nearest cluster within its allowed Hamming radius
    let best: BinaryCluster | null = null;
    let bestDist = Infinity;
    for (const c of this.clusters) {
      const d = hammingDist(bits, c.prototypeBits);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }

    if (best) {
      const maxH = this.clusterMaxHamming.get(best.symbol) ?? this.baseMergeHamming;
      if (bestDist <= maxH) {
        best.count++;
        return best.symbol;
      }
    }

    // Create a brand-new discrete symbol s_k (1-indexed so it never confuses with 0)
    const sym = `s${this.clusters.length + 1}`;
    const cleanProto = new Uint8Array(RETINA_DIM);
    const cellIdx = primaryBitIndex(bits);
    cleanProto[cellIdx] = 1;

    this.clusters.push({
      symbol: sym,
      prototypeBits: cleanProto,
      motorCellHint: cellIdx,
      count: 1,
    });
    this.symbolToCell.set(sym, cellIdx);
    return sym;
  }

  public observe(ev: PlaneEvent): PlaneCNSObservation {
    const coarseIn = this.assignCluster(ev.inputBits);
    const coarseOut = this.assignCluster(ev.outputBits);

    const inSymbol = ev.inputMicroCode ? `${coarseIn}·${ev.inputMicroCode}` : coarseIn;
    const outSymbol = ev.outputMicroCode ? `${coarseOut}·${ev.outputMicroCode}` : coarseOut;

    if (ev.inputMicroCode) {
      const cIn = this.symbolToCell.get(coarseIn);
      if (cIn !== undefined) this.symbolToCell.set(inSymbol, cIn);
    }
    if (ev.outputMicroCode) {
      const cOut = this.symbolToCell.get(coarseOut);
      if (cOut !== undefined) this.symbolToCell.set(outSymbol, cOut);
    }

    this.buffer.push({
      tick: ev.tick,
      inBits: new Uint8Array(ev.inputBits),
      outBits: new Uint8Array(ev.outputBits),
      inSym: inSymbol,
      outSym: outSymbol,
      source: ev.source,
    });
    if (this.buffer.length > 150) this.buffer.shift();

    const atoms: PlaneAtom[] = [
      {
        predicate: 'Resp',
        args: [inSymbol, outSymbol],
        tick: ev.tick,
        source: ev.source,
      },
    ];

    if (ev.flashBit !== null) {
      atoms.push({
        predicate: ev.flashBit === 1 ? 'Flash1' : 'Flash0',
        args: [inSymbol],
        tick: ev.tick,
        source: ev.source,
      });
    }

    if (ev.neighborSamples) {
      for (const [b1, b2] of ev.neighborSamples) {
        const s1 = this.assignCluster(b1);
        const s2 = this.assignCluster(b2);
        if (s1 !== s2) {
          atoms.push({
            predicate: 'Adj',
            args: [s1, s2],
            tick: ev.tick,
            source: ev.source,
          });
        }
      }
    }

    return {
      tick: ev.tick,
      source: ev.source,
      inSymbol,
      outSymbol,
      atoms,
      clusters: this.getClusters(),
      splitEvent: null,
    };
  }

  /**
   * Registers empirical adjacency pairs from a local motor shift sweep.
   */
  public observeNeighborPairs(pairs: [Uint8Array, Uint8Array][], tick: number): PlaneAtom[] {
    const atoms: PlaneAtom[] = [];
    for (const [b1, b2] of pairs) {
      const s1 = this.assignCluster(b1);
      const s2 = this.assignCluster(b2);
      if (s1 !== s2) {
        atoms.push({
          predicate: 'Adj',
          args: [s1, s2],
          tick,
          source: 'agent',
        });
      }
    }
    return atoms;
  }

  /**
   * Top-down SPLIT(Ok) command from Demiurge:
   * Tightens Hamming tolerance for Ok to 0 and separates distinct bit vectors in the buffer.
   */
  public splitCluster(targetSym: string): {
    created: string;
    recomputedAtoms: PlaneAtom[];
  } | null {
    const cluster = this.clusters.find((c) => c.symbol === targetSym);
    if (!cluster) return null;

    // Find distinct bit patterns currently merged under targetSym
    const distinctPatterns: Uint8Array[] = [];
    for (const entry of this.buffer) {
      for (const [bits, sym] of [
        [entry.inBits, entry.inSym],
        [entry.outBits, entry.outSym],
      ] as [Uint8Array, string][]) {
        if (sym === targetSym) {
          if (!distinctPatterns.some((p) => hammingDist(p, bits) === 0)) {
            distinctPatterns.push(bits);
          }
        }
      }
    }

    if (distinctPatterns.length < 2) {
      this.clusterMaxHamming.set(targetSym, 0);
      return null;
    }

    // Pick the pattern farthest from cluster.prototypeBits
    let farthest = distinctPatterns[0];
    let maxD = -1;
    for (const p of distinctPatterns) {
      const d = hammingDist(p, cluster.prototypeBits);
      if (d > maxD) {
        maxD = d;
        farthest = p;
      }
    }
    if (maxD === 0) return null;

    const newSym = `s${this.clusters.length + 1}`;
    const newCell = primaryBitIndex(farthest);
    const newProto = new Uint8Array(farthest);

    this.clusterMaxHamming.set(targetSym, 0);
    this.clusterMaxHamming.set(newSym, 0);
    this.clusters.push({
      symbol: newSym,
      prototypeBits: newProto,
      motorCellHint: newCell,
      count: 1,
    });
    this.symbolToCell.set(newSym, newCell);

    const recomputedAtoms: PlaneAtom[] = [];
    for (const entry of this.buffer) {
      let changed = false;
      if (entry.inSym === targetSym && hammingDist(entry.inBits, newProto) < hammingDist(entry.inBits, cluster.prototypeBits)) {
        entry.inSym = newSym;
        changed = true;
      }
      if (entry.outSym === targetSym && hammingDist(entry.outBits, newProto) < hammingDist(entry.outBits, cluster.prototypeBits)) {
        entry.outSym = newSym;
        changed = true;
      }
      if (changed) {
        recomputedAtoms.push({
          predicate: 'Resp',
          args: [entry.inSym, entry.outSym],
          tick: entry.tick,
          source: entry.source,
        });
      }
    }

    return { created: newSym, recomputedAtoms };
  }

  public getClusters(): BinaryCluster[] {
    return this.clusters.map((c) => ({ ...c }));
  }

  public getCellForSymbol(sym: string): number | null {
    return this.symbolToCell.get(sym) ?? null;
  }

  public getSymbolForCell(cellIdx: number): string | null {
    for (const c of this.clusters) {
      if (c.motorCellHint === cellIdx) return c.symbol;
    }
    return null;
  }
}
