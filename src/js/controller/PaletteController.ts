import { Constants } from "@/Constants";
import { Events } from "@/Events";
import { app } from "@/app";
import type { JQueryEvent } from "@/lib/jquery-1.8.0";
import { Shortcuts } from "@/service/keyboard/Shortcuts";
import { Dom } from "@/utils/Dom";
import { UserSettings } from "@/utils/UserSettings";
import { assertInitialized } from "@/utils/core";

/**
 * The PaletteController is responsible for handling the two color picker
 * widgets found in the left column, below the tools.
 */
export class PaletteController {
  private swapAnimationCleanup_: (() => void) | undefined = undefined;

  /**
   * @public
   */
  init(): void {
    $.subscribe(
      Events.SELECT_PRIMARY_COLOR,
      this.onColorSelected_.bind(this, { isPrimary: true })
    );
    $.subscribe(
      Events.SELECT_SECONDARY_COLOR,
      this.onColorSelected_.bind(this, { isPrimary: false })
    );

    const shortcuts = Shortcuts;
    assertInitialized(app.shortcutService, "shortcutService").registerShortcut(
      shortcuts.COLOR.SWAP,
      this.swapColors.bind(this)
    );
    assertInitialized(app.shortcutService, "shortcutService").registerShortcut(
      shortcuts.COLOR.RESET,
      this.resetColors.bind(this)
    );

    const spectrumCfg = {
      showPalette: true,
      showButtons: false,
      showInput: true,
      palette: [["rgba(0,0,0,0)"]],
      clickoutFiresChange: true,
      getDisplayFormat: function (): string {
        return UserSettings.get(UserSettings.COLOR_FORMAT);
      },

      beforeShow: function (tinycolor: {
        getAlpha: () => number;
        setAlpha: (arg0: number) => void;
      }) {
        if (tinycolor.getAlpha() > 0) {
          tinycolor.setAlpha(1);
        }
      }
    };

    // Initialize colorpickers:
    const colorPicker = $("#color-picker");
    colorPicker.spectrum(
      $.extend({ color: Constants.DEFAULT_PEN_COLOR }, spectrumCfg)
    );
    colorPicker.change({ isPrimary: true }, this.onPickerChange_.bind(this));
    this.setTitleOnPicker_(Constants.DEFAULT_PEN_COLOR, colorPicker.get(0));

    const secondaryColorPicker = $("#secondary-color-picker");
    secondaryColorPicker.spectrum(
      $.extend({ color: Constants.TRANSPARENT_COLOR }, spectrumCfg)
    );
    secondaryColorPicker.change(
      { isPrimary: false },
      this.onPickerChange_.bind(this)
    );
    this.setTitleOnPicker_(
      Constants.TRANSPARENT_COLOR,
      secondaryColorPicker.get(0)
    );

    const swapColorsIcon = Dom.getElement<HTMLElement>(".swap-colors-button");
    swapColorsIcon.addEventListener("click", this.swapColors.bind(this));
  }

  /**
   * @private
   */
  onPickerChange_(evt: JQueryEvent): void {
    const inputPicker = evt.target as HTMLInputElement;
    let color = inputPicker.value;

    if (color != Constants.TRANSPARENT_COLOR) {
      // Unless the color is TRANSPARENT_COLOR, format it to hexstring, as
      // expected by the rest of the application.
      color = window.tinycolor(color).toHexString();
    }

    if (assertInitialized(evt.data, "data").isPrimary) {
      this.setPrimaryColor_(color);
    } else {
      this.setSecondaryColor_(color);
    }
  }

  /**
   * @private
   */
  onColorSelected_(
    args: { isPrimary: boolean },
    _evt: JQueryEvent,
    color: string
  ): void {
    if (args.isPrimary) {
      this.setPrimaryColor_(color);
    } else {
      this.setSecondaryColor_(color);
    }
  }

  setPrimaryColor_(color: string): void {
    this.updateColorPicker_(
      color,
      Dom.getElement<HTMLInputElement>("#color-picker")
    );
    $.publish(Events.PRIMARY_COLOR_SELECTED, [color]);
  }

  setSecondaryColor_(color: string): void {
    this.updateColorPicker_(
      color,
      Dom.getElement<HTMLInputElement>("#secondary-color-picker")
    );
    $.publish(Events.SECONDARY_COLOR_SELECTED, [color]);
  }

  swapColors(): void {
    this.animateColorPickerSwap_();
    const primaryColor = assertInitialized(
      app.selectedColorsService,
      "selectedColorsService"
    ).getPrimaryColor();
    this.setPrimaryColor_(
      assertInitialized(
        app.selectedColorsService,
        "selectedColorsService"
      ).getSecondaryColor()
    );
    this.setSecondaryColor_(primaryColor);
  }

  private animateColorPickerSwap_(): void {
    const paletteWrapper = Dom.getElement<HTMLElement>(".palette-wrapper");
    if (this.swapAnimationCleanup_) {
      this.swapAnimationCleanup_();
    }

    const primaryPreview = assertInitialized(
      paletteWrapper.querySelector<HTMLElement>(
        ".tool-color-picker:nth-child(1) .sp-replacer"
      ),
      "primaryColorPreview"
    );
    const secondaryPreview = assertInitialized(
      paletteWrapper.querySelector<HTMLElement>(
        ".tool-color-picker:nth-child(2) .sp-replacer"
      ),
      "secondaryColorPreview"
    );
    const primaryRect = primaryPreview.getBoundingClientRect();
    const secondaryRect = secondaryPreview.getBoundingClientRect();
    const createClone = (source: HTMLElement, rect: DOMRect): HTMLElement => {
      const clone = source.cloneNode(true) as HTMLElement;
      clone.classList.add("color-picker-swap-clone");
      clone.setAttribute("aria-hidden", "true");
      clone.style.position = "fixed";
      clone.style.left = `${rect.left}px`;
      clone.style.top = `${rect.top}px`;
      clone.style.width = `${rect.width}px`;
      clone.style.height = `${rect.height}px`;
      clone.style.boxSizing = "border-box";
      clone.style.margin = "0";
      clone.style.zIndex = "10000";
      clone.style.pointerEvents = "none";
      clone.style.transform = "translate(0, 0)";
      return clone;
    };
    const primaryClone = createClone(primaryPreview, primaryRect);
    const secondaryClone = createClone(secondaryPreview, secondaryRect);
    const clones = [primaryClone, secondaryClone];
    let completedTransitions = 0;
    let cleanupTimer = 0;

    const cleanup = (): void => {
      window.clearTimeout(cleanupTimer);
      clones.forEach((clone) => {
        if (clone.parentNode) {
          clone.parentNode.removeChild(clone);
        }
      });
      paletteWrapper.classList.remove("color-swap-animating");
      if (this.swapAnimationCleanup_ === cleanup) {
        this.swapAnimationCleanup_ = undefined;
      }
    };
    const onTransitionEnd = (event: TransitionEvent): void => {
      if (
        event.target !== event.currentTarget ||
        event.propertyName !== "transform"
      ) {
        return;
      }
      completedTransitions += 1;
      if (completedTransitions === clones.length) {
        cleanup();
      }
    };

    this.swapAnimationCleanup_ = cleanup;
    clones.forEach((clone) => {
      clone.addEventListener("transitionend", onTransitionEnd);
      document.body.appendChild(clone);
    });
    paletteWrapper.classList.add("color-swap-animating");
    cleanupTimer = window.setTimeout(cleanup, 450);
    window.requestAnimationFrame(() => {
      if (this.swapAnimationCleanup_ !== cleanup) {
        return;
      }
      primaryClone.style.transform = `translate(${
        secondaryRect.left - primaryRect.left
      }px, ${secondaryRect.top - primaryRect.top}px)`;
      secondaryClone.style.transform = `translate(${
        primaryRect.left - secondaryRect.left
      }px, ${primaryRect.top - secondaryRect.top}px)`;
    });
  }

  resetColors(): void {
    this.setPrimaryColor_(Constants.DEFAULT_PEN_COLOR);
    this.setSecondaryColor_(Constants.TRANSPARENT_COLOR);
  }

  /**
   * @private
   */
  updateColorPicker_(color: string, colorPicker: HTMLInputElement): void {
    const jqueryColorPicker = $(colorPicker);
    if (color == Constants.TRANSPARENT_COLOR) {
      // We can set the current palette color to transparent.
      // You can then combine this transparent color with an advanced
      // tool for customized deletions.
      // Eg: bucket + transparent: Delete a colored area
      //     Stroke + transparent: hollow out the equivalent of a stroke

      // The colorpicker can't be set to a transparent state.
      // We set its background to white and insert the
      // string "TRANSPARENT" to mimic this state:
      jqueryColorPicker.spectrum("set", Constants.TRANSPARENT_COLOR);
      colorPicker.value = Constants.TRANSPARENT_COLOR;
    } else {
      jqueryColorPicker.spectrum("set", color);
    }
    this.setTitleOnPicker_(color, colorPicker);
  }

  setTitleOnPicker_(title: string, colorPicker: HTMLElement): void {
    const parent = assertInitialized(
      colorPicker.parentElement,
      "parentElement"
    );
    title = parent.dataset.initialTitle + "<br/>" + title;
    parent.dataset.originalTitle = title;
  }
}
