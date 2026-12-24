import { singleton } from 'tsyringe';
import { AbstractNewComponent } from './AbstractNewComponent';

export { NewActivity };

@singleton()
class NewActivity extends AbstractNewComponent {
    nameOfComponent: string = 'Activity';
    sampleFilename: string = 'MyActivity.java';
    snippetName: string = 'Activity';
}
