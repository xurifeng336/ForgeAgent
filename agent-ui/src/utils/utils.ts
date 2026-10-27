
export default {

    isMobile():boolean{
        const userAgent = navigator.userAgent || navigator.vendor ;

        // 检查常见的手机、平板设备关键词
        if (/android|iphone|ipad|ipod|blackberry|windows phone/i.test(userAgent)) {
        return true;
        }
        return false;
    },

    getUUID():string {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
                                                        const r = (Math.random() * 16) | 0;
                                                        const v = c === 'x' ? r : (r & 0x3) | 0x8;
                                                        return v.toString(16);
                                                    });
    }

}