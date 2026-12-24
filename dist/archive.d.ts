/** Only these files belong to a managed installation. */
export declare function isReleaseFile(name: string): boolean;
export declare function extract(tarball: string, dest: string, signal?: AbortSignal): Promise<void>;
