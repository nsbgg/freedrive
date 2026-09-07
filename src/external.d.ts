declare module "osm-pbf-parser-node" {
  export function createOSMStream(file: string, options?: any): AsyncGenerator<any, void, unknown>;
}
