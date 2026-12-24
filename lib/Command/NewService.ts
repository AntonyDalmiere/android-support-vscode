import { singleton } from 'tsyringe';
import { AbstractNewComponent } from './AbstractNewComponent';

export { NewService };

@singleton()
class NewService extends AbstractNewComponent {
    nameOfComponent: string = 'Service';
    sampleFilename: string = 'MyService.java';
    snippetName: string = 'Service';
}
