// Link CSS file
const linkDropdown = document.createElement("link");
linkDropdown.rel = "stylesheet";
linkDropdown.href = "/components/dropdown.css";
document.head.appendChild(linkDropdown);

function dropdown_comp() {
  const form = document.querySelector(".form") as HTMLFormElement;
  const requiredFields = form.querySelectorAll("input[required]");
  const dialogSubmit = document.querySelector(
    ".dialogSubmit",
  ) as HTMLButtonElement;
  requiredFields.forEach((field) => {
    field.addEventListener("keyup", () => checkRequiredFields(form));
  });

  function checkRequiredFields(form: HTMLFormElement) {
    // true if all required fields are filled
    let returnBool = true;
    requiredFields.forEach((field) => {
      if ((field as HTMLInputElement).value === "") returnBool = false;
    });

    returnBool
      ? dialogSubmit.removeAttribute("disabled")
      : dialogSubmit.setAttribute("disabled", "true");

    return returnBool;
  }

  const optionClicked = (e: HTMLElement) => {
    const div = e.parentElement?.parentElement as HTMLElement;
    const options = div.querySelectorAll(".dropdown-content a");
    const path = e.getAttribute("data-path") as string;
    const div_input = div.querySelector("input") as HTMLInputElement;
    const div_dropbtn = div.querySelector(".dropbtn") as HTMLElement;

    div_input.value = path;
    div_input.setAttribute("value", path);
    div_input.innerText = path;
    div_dropbtn.textContent = e.textContent;
    div.getElementsByClassName("dropdown-content")[0].classList.add("hide");

    options.forEach((option) => (option.className = ""));
    e.classList.add("selected");
    checkRequiredFields(form);
  };

  const dropdownFunctionality = (div: HTMLDivElement) => {
    const dropdown_content = div.querySelector(".dropdown-content");
    const dropbtn = div.querySelector(".dropbtn") as HTMLElement;

    div.classList.add("dd");

    document.body.addEventListener("click", (e) => {
      if (!div.contains(e.target as HTMLElement))
        dropdown_content?.classList.add("hide");
    });
    document.body.addEventListener("keyup", (e) => {
      if (e.key === "Escape") dropdown_content?.classList.add("hide");
    });

    dropbtn.addEventListener("click", () => {
      dropdown_content?.classList.toggle("hide");
    });
    dropbtn.parentElement
      ?.querySelector("img")
      ?.addEventListener("click", () => {
        dropdown_content?.classList.toggle("hide");
      });

    dropbtn?.addEventListener("keydown", (e: Event) => {
      let keyboardEvent = <KeyboardEvent>e;
      const eTarget = e.target as HTMLElement;
      const optionPath =
        eTarget?.parentElement?.querySelector("input")?.textContent;
      const option = eTarget?.parentElement?.querySelector(
        "a[data-path='" + optionPath + "']",
      );
      let t: HTMLElement;

      if (keyboardEvent.key === "ArrowUp") {
        option == null
          ? (t = (e.target as HTMLElement).parentElement?.querySelector(
              ".dropdown-content a",
            ) as HTMLElement)
          : (t = option?.previousElementSibling as HTMLElement);

        if (t == null) return;
        dropdown_content?.classList.contains("hide")
          ? optionClicked(t)
          : t.focus();
      }

      if (keyboardEvent.key === "ArrowDown") {
        option == null
          ? (t = (e.target as HTMLElement).parentElement?.querySelector(
              ".dropdown-content a",
            ) as HTMLElement)
          : (t = option?.nextElementSibling as HTMLElement);

        if (t == null) return;
        e.preventDefault();
        dropdown_content?.classList.contains("hide")
          ? optionClicked(t)
          : t.focus();
      }
    });

    dropdown_content?.addEventListener("keydown", (e: Event) => {
      let keyboardEvent = <KeyboardEvent>e;
      const eTarget = e.target as HTMLElement;
      if (keyboardEvent.key === "Enter") optionClicked(eTarget);
      if (keyboardEvent.key === "ArrowUp")
        (eTarget.previousElementSibling as HTMLElement)?.focus();
      if (keyboardEvent.key === "ArrowDown")
        (eTarget.nextElementSibling as HTMLElement)?.focus();
    });
    dropdown_content?.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).tagName === "A")
        optionClicked(e.target as HTMLElement);
    });
  };

  document.querySelectorAll(".dropdown").forEach((div) => {
    if (!div.classList.contains("dd"))
      dropdownFunctionality(div as HTMLDivElement);
  });
}
