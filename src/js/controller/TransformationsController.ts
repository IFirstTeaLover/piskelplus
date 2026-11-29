import { Events } from "@/Events";
import { ToolIconBuilder } from "@/tools/ToolIconBuilder";
import type { AbstractTransformTool } from "@/tools/transform/AbstractTransformTool";
import { Center } from "@/tools/transform/Center";
import { Clone } from "@/tools/transform/Clone";
import { Crop } from "@/tools/transform/Crop";
import { Flip } from "@/tools/transform/Flip";
import { Rotate } from "@/tools/transform/Rotate";
import { Dom } from "@/utils/Dom";

type TransformTool = AbstractTransformTool | Crop;

export class TransformationsController {
  tools: TransformTool[];
  toolIconBuilder: ToolIconBuilder;
  container: HTMLElement | undefined;

  constructor() {
    this.tools = [
      new Flip(),
      new Rotate(),
      new Clone(),
      new Center(),
      new Crop()
    ];

    this.toolIconBuilder = new ToolIconBuilder();
  }

  init(): void {
    this.container = Dom.getElement<HTMLElement>(".transformations-container");
    this.container.addEventListener(
      "click",
      this.onTransformationClick_.bind(this)
    );

    this.createToolsDom_();
  }

  applyTool(toolId: string, evt: MouseEvent): void {
    this.tools.forEach((tool: TransformTool) => {
      if (tool.toolId === toolId) {
        $.publish(Events.TRANSFORMATION_EVENT, [toolId, evt]);
        tool.applyTransformation(evt);
      }
    });
  }

  onTransformationClick_(evt: MouseEvent): void {
    const toolId = (evt.target as HTMLElement).dataset.toolId;
    if (toolId) {
      this.applyTool(toolId, evt);
    }
  }

  createToolsDom_(): void {
    const html = this.tools.reduce((p: string, tool: TransformTool) => {
      return p + this.toolIconBuilder.createIcon(tool, "left");
    }, "");
    const toolsContainer = Dom.getElement<HTMLElement>(
      ".tools-wrapper",
      this.container
    );
    toolsContainer.innerHTML = html;
  }
}
