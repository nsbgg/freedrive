// Link CSS file
const linkMask = document.createElement("link");
linkMask.rel = "stylesheet";
linkMask.href = "/components/mask.css";
document.head.appendChild(linkMask);

class mask extends HTMLElement {
  maskElement: HTMLElement;
  constructor() {
    super();
    const image = this.getAttribute("img");
    if (!image) console.log("No image attribute found.");
    let color = this.getAttribute("color");

    this.innerHTML = `<div class='noselect mask'></div>`;

    const maskElement = this.querySelector(".mask") as HTMLElement;
    this.maskElement = maskElement;

    maskElement.style.maskImage = `url(${image})`;
    maskElement.style.webkitMaskImage = `url(${image})`;

    if (color?.includes("#")) {
      maskElement.style.backgroundColor = color;
    } else if (color) maskElement.classList.add(color);
  }

  static get observedAttributes() {
    return ["img", "color"];
  }

  attributeChangedCallback(name: string, oldValue: string, newValue: string) {
    const maskElement = this.maskElement;
    if (name == "img") {
      maskElement.style.maskImage = `url(${newValue})`;
      maskElement.style.webkitMaskImage = `url(${newValue})`;
    }
    if (name == "color") {
      if (newValue.includes("#")) {
        maskElement.style.backgroundColor = newValue;
      } else {
        maskElement.classList.add(newValue);
      }
    }
  }
}

customElements.define("icon-mask", mask);
