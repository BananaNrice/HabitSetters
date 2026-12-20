// A phone coming back from the background often loses its first request ("the network
// connection was lost"). Trying once more after a short pause hides that blip.
export async function retryOnce<T>(load: () => Promise<T>, pauseMs = 1500): Promise<T> {
  try {
    return await load();
  } catch {
    await new Promise((done) => setTimeout(done, pauseMs));
    return load();
  }
}
