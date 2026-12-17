import * as React from 'react';
import * as ReactDom from 'react-dom';
import { Version } from '@microsoft/sp-core-library';
import { IPropertyPaneConfiguration, PropertyPaneLabel, PropertyPaneToggle } from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';
import * as strings from 'InnovationPulseWebPartStrings';
import InnovationPulse from './components/InnovationPulse';
import { IInnovationPulseService } from './services/IInnovationPulseService';
import { createListsService, dataSourcePane, listSettings } from './internalNetwork';

export interface IInnovationPulseWebPartProps { enableTracking: boolean; }
export default class InnovationPulseWebPart extends BaseClientSideWebPart<IInnovationPulseWebPartProps> {
  private service: IInnovationPulseService | undefined;
  private serviceKey = '';
  public render(): void {
    const settings = listSettings(this.properties.enableTracking === true);
    const key = JSON.stringify(settings);
    if (!this.service || key !== this.serviceKey) {
      this.serviceKey = key;
      this.service = createListsService(this.context, settings);
    }
    // Changing list settings remounts the UI, discarding responses from the old service.
    ReactDom.render(React.createElement(InnovationPulse, { service: this.service, key }), this.domElement);
  }
  protected onDispose(): void { ReactDom.unmountComponentAtNode(this.domElement); }
  protected get dataVersion(): Version { return Version.parse('1.0'); }
  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return { pages: [{ header: { description: strings.PropertyPaneDescription }, groups: [{ groupName: dataSourcePane.groupName, groupFields: [
      ...dataSourcePane.labels.map(label => PropertyPaneLabel(label.target, { text: label.text })),
      PropertyPaneToggle('enableTracking', { label: 'Record readership interactions', onText: 'Enabled', offText: 'Disabled' })
    ] }] }] };
  }
}