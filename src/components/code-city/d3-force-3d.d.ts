declare module "d3-force-3d" {
  export type SimulationNode = {
    x?: number;
    y?: number;
    z?: number;
    vx?: number;
    vy?: number;
    vz?: number;
  };
  type Force = object;
  type Simulation<N> = {
    force: (name: string, force: Force) => Simulation<N>;
    stop: () => Simulation<N>;
    tick: (iterations: number) => Simulation<N>;
  };
  export function forceSimulation<N extends SimulationNode>(
    nodes: N[],
    dimensions: number,
  ): Simulation<N>;
  export function forceManyBody(): Force & { strength: (value: number) => Force };
  export function forceCenter(x: number, y: number, z: number): Force;
  export function forceCollide(radius: number): Force;
}
