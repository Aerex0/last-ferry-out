/** Shown until the title appears: how much of the city has arrived, and a way to go on when a download fails. */
export function createLoadingScreen(element) {
  const bar = element.querySelector('.loading-bar');
  const percent = element.querySelector('.loading-percent');
  const status = element.querySelector('.loading-status');
  const retry = element.querySelector('button');
  const announce = status.textContent;

  const showProgress = (share) => {
    const value = Math.floor(share * 100);
    bar.style.setProperty('--share', share);
    bar.setAttribute('aria-valuenow', value);
    percent.textContent = `${value}%`;
  };

  const askToRetry = async () => {
    document.documentElement.classList.add('failed');
    status.textContent = 'Part of the city did not arrive. Check your connection and try again.';
    retry.hidden = false;
    retry.focus();
    await new Promise((resolve) => retry.addEventListener('click', resolve, { once: true }));
    document.documentElement.classList.remove('failed');
    status.textContent = announce;
    retry.hidden = true;
  };

  return {
    showProgress,
    /** Calls `load` again each time that it fails and the player wants to go on. */
    async untilLoaded(load) {
      for (;;) {
        try {
          const loaded = await load();
          status.textContent = 'Starting the engine';
          return loaded;
        } catch (error) {
          console.error(error);
          await askToRetry();
        }
      }
    },
    finish: () => document.documentElement.classList.add('ready'),
  };
}
