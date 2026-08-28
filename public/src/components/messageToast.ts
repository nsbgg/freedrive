// Link CSS file
const linkToast = document.createElement("link");
linkToast.rel = "stylesheet";
linkToast.href = "/components/messageToast.css";
document.head.appendChild(linkToast);

class messageToast extends HTMLElement {
  protected toastID: string;
  protected toastTitle: string;
  protected toastContent: string;
  protected toast: HTMLElement | null = null;
  protected timer: number = 5000;
  protected time: number = 0;

  constructor() {
    super();
    // console.log(this);
    this.toastID = crypto.randomUUID();
    this.toastTitle = this.getAttribute("title") ?? "Toast Title";
    this.toastContent = this.getAttribute("content") ?? "Toast Content";
  }

  async connectedCallback() {
    const toastFadeOutTime = 2000; // Time in ms after which the toast will be removed

    this.toast = this.getElementsByClassName("toast")[0] as HTMLDivElement;
    this.innerHTML = `
            <div class="toast" id="toast">
            <progress value="100" max="100"></progress>
                <div class="toast-content">
                    <p class="title lobster">${this.toastTitle}</p>
                    <p class="content londrinaSolid">${this.toastContent}</p>
                </div>
            </div>
        `;

    const type = this.getAttribute("data-type");
    if (type) {
      this.toast = this.querySelector(".toast") as HTMLElement;
      this.toast.classList.add(`toast-${type}`);
    }

    let hideTimeout: number | null = null;
    const progressBar = this.querySelector("progress") as HTMLProgressElement;

    const updateProgress = () => {
      if (this.time < this.timer) {
        this.time += 10;
        progressBar.value = ((this.timer - this.time) / this.timer) * 100;
      } else {
        this.toast = this.querySelector(".toast") as HTMLElement;
        this.toast.classList.add("remove");
        setTimeout(() => {
          this.remove();
        }, toastFadeOutTime);
        clearInterval(interval);
      }
    };

    let interval = setInterval(updateProgress, 10);

    const startHideTimeout = () => {
      hideTimeout = window.setTimeout(() => {
        clearInterval(interval);
        this.toast = this.querySelector(".toast") as HTMLElement;
        this.toast.classList.add("remove");
        setTimeout(() => {
          this.remove();
        }, toastFadeOutTime);
      }, this.timer - this.time);
    };

    const clearHideTimeout = () => {
      if (hideTimeout) {
        clearTimeout(hideTimeout);
        hideTimeout = null;
      }
    };

    this.addEventListener("mouseenter", () => {
      clearHideTimeout();
      clearInterval(interval);
    });

    this.addEventListener("mouseleave", () => {
      startHideTimeout();
      clearInterval(interval);
      interval = setInterval(updateProgress, 10);
    });

    startHideTimeout();
  }

  static get observedAttributes() {
    return ["title", "content", "time"];
  }

  attributeChangedCallback(name: string, oldValue: string, newValue: string) {
    if (name == "title") {
      this.toastTitle = newValue;
      const title = this.querySelector(".title") as HTMLParagraphElement;
      if (title) title.innerHTML = newValue;
    }
    if (name == "content") {
      this.toastContent = newValue;
      const content = this.querySelector(".content") as HTMLParagraphElement;
      if (content) content.innerHTML = newValue;
    }
    if (name == "time") {
      //   this.timer = parseInt(newValue);
      const progressBar = this.querySelector("progress") as HTMLProgressElement;
      //   progressBar.max = newValue;
      if (progressBar) progressBar.value = +newValue;
    }
  }
}

customElements.define("message-toast", messageToast);
