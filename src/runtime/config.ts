// Set these once when selecting the public repository trusted to run site code.
const trustedRepository = '';
const trustedBranch = 'main';

export const runtimeRepository = import.meta.env.PUBLIC_RUNTIME_MDX_REPOSITORY ?? trustedRepository;
export const runtimeBranch = (import.meta.env.PUBLIC_RUNTIME_MDX_BRANCH ?? trustedBranch).trim();

export const sanityProject = '6zswo7hy';
export const sanityDataset = 'production';
// Keep legacy GitHub configurations working when no provider is specified.
export const runtimeProvider = import.meta.env.PUBLIC_RUNTIME_CONTENT_PROVIDER ??
  (runtimeRepository ? 'github' : 'sanity');
export const runtimeEnabled = runtimeProvider === 'sanity' ||
  (runtimeProvider === 'github' && Boolean(runtimeRepository));
