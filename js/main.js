(() => {
  "use strict";

  const PAGE_COUNT = 24;
  const PAGE_RATIO = 2380 / 3368; // width / height of every page
  const MAX_PAGE_WIDTH = 620;
  const FLIPPING_TIME = 800;
  const LAST_SPREAD_INDEX = Math.ceil((PAGE_COUNT - 2) / 2) + 1;

  const stage = document.getElementById("stage");
  const modeButtons = Array.from(document.querySelectorAll(".mode-btn"));
  const prevButton = document.querySelector(".stage-arrow--prev");
  const nextButton = document.querySelector(".stage-arrow--next");

  const state = {
    mode: "spread",
    page: 0,
    pageWidth: 0,
    pageHeight: 0,
    book: null,
    pageFlip: null,
  };

  let resizeTimer = 0;

  function pageSrc(index) {
    return `pages-web/${String(index + 1).padStart(2, "0")}.webp`;
  }

  function pageSrcFallback(index) {
    return `pages/${String(index + 1).padStart(2, "0")}.png`;
  }

  function computeSize() {
    const rect = stage.getBoundingClientRect();
    const vw = window.innerWidth;
    const wide = vw >= 900;

    const padX = wide
      ? Math.max(64, Math.min(96, vw * 0.055))
      : Math.max(14, Math.min(26, vw * 0.045));
    const padY = wide ? 16 : 10;

    const availableWidth = Math.max(160, rect.width - padX * 2);
    const availableHeight = Math.max(220, rect.height - padY * 2);

    const pageWidth = Math.min(
      state.mode === "spread" ? availableWidth / 2 : availableWidth,
      availableHeight * PAGE_RATIO,
      MAX_PAGE_WIDTH
    );

    const width = Math.max(120, Math.floor(pageWidth));
    const height = Math.max(170, Math.floor(width / PAGE_RATIO));

    return { width, height };
  }

  function coverShift(mode, page, pageWidth) {
    if (mode !== "spread") return 0;
    if (page <= 0) return -pageWidth / 2;
    if (page >= PAGE_COUNT - 1) return pageWidth / 2;
    return 0;
  }

  function setBookShift(shift, animate = true) {
    if (!state.book) return;

    if (!animate) {
      state.book.style.transition = "none";
    }

    state.book.style.transform = shift
      ? `translateX(${shift}px)`
      : "translateX(0)";

    if (!animate) {
      // Force the style to be applied before restoring the transition.
      void state.book.offsetWidth;
      state.book.style.transition = "";
    }
  }

  function applyCoverOffset(animate = true) {
    setBookShift(coverShift(state.mode, state.page, state.pageWidth), animate);
  }

  function spreadIndexForPage(page) {
    if (page <= 0) return 0;
    return Math.ceil(page / 2);
  }

  function firstPageForSpread(index) {
    if (index <= 0) return 0;
    return Math.min(index * 2 - 1, PAGE_COUNT - 1);
  }

  function targetPageForFlip(page, direction) {
    const index = spreadIndexForPage(page);
    const targetIndex = direction === 1 ? index - 1 : index + 1;

    if (targetIndex < 0) return 0;
    if (targetIndex > LAST_SPREAD_INDEX) return PAGE_COUNT - 1;
    return firstPageForSpread(targetIndex);
  }

  function updateArrows() {
    if (!prevButton || !nextButton) return;
    prevButton.disabled = state.page <= 0;
    nextButton.disabled = state.page >= PAGE_COUNT - 1;
  }

  function destroyBook() {
    if (state.pageFlip) {
      try {
        state.pageFlip.destroy();
      } catch (error) {
        // The library can throw when destroyed in the middle of a flip;
        // removing the element afterwards still cleans everything up.
      }
      state.pageFlip = null;
    }

    if (state.book) {
      state.book.remove();
      state.book = null;
    }
  }

  function createPages() {
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < PAGE_COUNT; index += 1) {
      const page = document.createElement("div");
      page.className = "page";

      const image = document.createElement("img");
      image.src = pageSrc(index);
      image.alt = `Страница ${String(index + 1).padStart(2, "0")}`;
      image.draggable = false;
      image.decoding = "async";
      if (index < 2) image.fetchPriority = "high";

      image.addEventListener(
        "error",
        () => {
          const fallback = pageSrcFallback(index);
          if (!image.src.endsWith(fallback)) image.src = fallback;
        },
        { once: true }
      );

      page.appendChild(image);
      fragment.appendChild(page);
    }

    return fragment;
  }

  function buildBook() {
    const { width: pageWidth, height: pageHeight } = computeSize();
    state.pageWidth = pageWidth;
    state.pageHeight = pageHeight;

    const previousPage = Math.max(0, Math.min(PAGE_COUNT - 1, state.page));

    destroyBook();

    const book = document.createElement("div");
    book.className = "book";
    book.style.width = `${state.mode === "spread" ? pageWidth * 2 : pageWidth}px`;
    book.style.height = `${pageHeight}px`;

    book.appendChild(createPages());
    stage.appendChild(book);
    state.book = book;

    const pageFlip = new window.St.PageFlip(book, {
      size: "fixed",
      width: pageWidth,
      height: pageHeight,
      autoSize: false,
      usePortrait: state.mode === "single",
      showCover: true,
      drawShadow: true,
      maxShadowOpacity: 0.5,
      flippingTime: FLIPPING_TIME,
      startPage: previousPage,
      useMouseEvents: true,
      showPageCorners: true,
      disableFlipByClick: false,
      mobileScrollSupport: true,
      swipeDistance: 24,
      clickEventForward: true,
      startZIndex: 0,
    });

    pageFlip.on("flip", (event) => {
      const page = Number(event.data);
      state.page = Number.isFinite(page) ? page : 0;
      applyCoverOffset();
      updateArrows();
    });

    pageFlip.on("changeState", (event) => {
      if (event.data !== "flipping" || state.mode !== "spread") return;

      const render = pageFlip.getRender();
      const direction =
        render && typeof render.getDirection === "function"
          ? render.getDirection()
          : null;

      if (direction !== 0 && direction !== 1) return;

      // Move the book while the cover opens or closes, so that a closed
      // cover is always centred on the screen once the flip is over.
      const targetPage = targetPageForFlip(state.page, direction);
      setBookShift(coverShift("spread", targetPage, state.pageWidth));
    });

    pageFlip.loadFromHTML(book.querySelectorAll(".page"));

    const actualPage = pageFlip.getCurrentPageIndex();
    if (Number.isFinite(actualPage)) state.page = actualPage;

    state.pageFlip = pageFlip;
    applyCoverOffset(false);
    updateArrows();
  }

  function setMode(mode) {
    if (mode !== "spread" && mode !== "single") return;
    if (mode === state.mode) return;

    state.mode = mode;

    modeButtons.forEach((button) => {
      const active = button.dataset.mode === mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    buildBook();
  }

  function flipPrev() {
    if (state.pageFlip) state.pageFlip.flipPrev();
  }

  function flipNext() {
    if (state.pageFlip) state.pageFlip.flipNext();
  }

  function handleViewportChange() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const { width, height } = computeSize();

      // Small viewport changes (for example a mobile browser toolbar) do not
      // need a rebuild when the book keeps exactly the same dimensions.
      if (state.book && width === state.pageWidth && height === state.pageHeight) {
        return;
      }

      buildBook();
    }, 180);
  }

  modeButtons.forEach((button) => {
    button.addEventListener("click", () => setMode(button.dataset.mode));
  });

  if (prevButton) prevButton.addEventListener("click", flipPrev);
  if (nextButton) nextButton.addEventListener("click", flipNext);

  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      flipPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      flipNext();
    }
  });

  window.addEventListener("resize", handleViewportChange);
  window.addEventListener("orientationchange", handleViewportChange);

  if (!window.St || typeof window.St.PageFlip !== "function") {
    const message = document.createElement("p");
    message.className = "fallback";
    message.textContent =
      "Не удалось загрузить библиотеку перелистывания. Проверьте подключение к интернету и обновите страницу.";
    stage.appendChild(message);
    return;
  }

  buildBook();
})();
