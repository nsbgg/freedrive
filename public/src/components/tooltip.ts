// Link CSS file
const linkTooltip = document.createElement("link");
linkTooltip.rel = "stylesheet";
linkTooltip.href = "/components/tooltip.css";
document.head.appendChild(linkTooltip);

const tooltips = document.querySelectorAll("[data-tooltip]");

tooltips.forEach((tooltip) => {
  const tooltipValue = tooltip.getAttribute("data-tooltip");
  if (!tooltipValue) return;

  const tooltipText = tooltipValue.split(",")[0];
  const tooltipPosition = tooltipValue.split(",")[1] ?? "bottom";

  const tooltipDiv = document.createElement("div");
  tooltipDiv.classList.add("tooltip", "londrinaSolid", "hide", tooltipPosition);
  tooltipDiv.textContent = tooltipText;
  document.body.appendChild(tooltipDiv);

  tooltip.addEventListener("mouseenter", () => {
    tooltipDiv.classList.toggle("hide");

    const scrollY = window.scrollY;
    const rect = tooltip.getBoundingClientRect();
    const tooltipRect = tooltipDiv.getBoundingClientRect();
    const tooltipRectHeight = tooltipRect.height == 0 ? 30 : tooltipRect.height;
    const halfRectHeight = rect.height / 2;

    let top: number, left: number;
    switch (tooltipPosition) {
      case "top":
        top = rect.top - tooltipRectHeight - 5;
        left = rect.left + rect.width / 2;
        break;
      case "right":
        top = rect.top + halfRectHeight;
        left = rect.right + 5;
        break;
      case "left":
        top = rect.top + halfRectHeight;
        left = rect.left - tooltipRect.width - 5;
        console.log(left);
        break;
      default: // Bottom (default case)
        top = rect.bottom + 5;
        left = rect.left + rect.width / 2;
        break;
    }

    top += scrollY;
    tooltipDiv.style.top = `${top}px`;
    tooltipDiv.style.left = `${left}px`;
  });

  tooltip.addEventListener("mouseleave", () => {
    tooltipDiv.classList.toggle("hide");
  });
});
