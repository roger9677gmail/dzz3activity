export const EVENT_TYPES = {
  puja: {
    value: 'puja',
    label: '法會',
    adminLabel: '法會活動',
    registrationListLabel: '祈福名單',
    registrationCountLabel: '祈福',
    registrationSheetName: '祈福報名',
    registrationExportLabel: '祈福報名',
    participantLabel: '功德主(陽上)',
    participantPlaceholder: '功德主(陽上)姓名',
    contentLabel: '超渡內容',
    contentHeader: '超度內容',
    contentPlaceholder: '超渡內容（如：歷代祖先、冤親債主等）',
    itemHeader: '項目',
    amountHeader: '金額',
    receiptTitleLabel: '收據抬頭',
    showReceiptTitle: true,
    requireItemColumnInExcel: true,
    excelHint: '支援欄位：功德主、超度內容、金額、項目、收據抬頭',
    excelParticipantAliases: ['功德主', '陽上'],
    excelContentAliases: ['超度', '超渡'],
    defaultItems: [],
  },
  camp: {
    value: 'camp',
    label: '夏令營',
    adminLabel: '夏令營活動',
    registrationListLabel: '報名名單',
    registrationCountLabel: '報名',
    registrationSheetName: '夏令營報名',
    registrationExportLabel: '夏令營報名',
    participantLabel: '姓名',
    participantPlaceholder: '姓名',
    contentLabel: '',
    contentHeader: '',
    contentPlaceholder: '',
    itemHeader: '梯次/項目',
    amountHeader: '費用',
    receiptTitleLabel: '收據抬頭',
    showReceiptTitle: false,
    requireItemColumnInExcel: false,
    excelHint: '支援欄位：姓名、報名人、參加者姓名；單一報名項目時可不填項目',
    excelParticipantAliases: ['姓名', '報名人', '參加者姓名', '學員姓名', '學生姓名'],
    excelContentAliases: [],
    defaultItems: [
      {
        name: '夏令營報名',
        description: '',
        price: 0,
        allow_custom_price: false,
        requires_name: true,
        requires_content: false,
        content_example: '',
        gift_quantity: 0,
        gift_uid: '',
      },
    ],
  },
  general: {
    value: 'general',
    label: '一般活動',
    adminLabel: '一般活動',
    registrationListLabel: '報名名單',
    registrationCountLabel: '報名',
    registrationSheetName: '活動報名',
    registrationExportLabel: '活動報名',
    participantLabel: '姓名',
    participantPlaceholder: '姓名',
    contentLabel: '備註內容',
    contentHeader: '內容',
    contentPlaceholder: '請輸入內容',
    itemHeader: '項目',
    amountHeader: '金額',
    receiptTitleLabel: '收據抬頭',
    showReceiptTitle: true,
    requireItemColumnInExcel: false,
    excelHint: '支援欄位：姓名、項目、金額、收據抬頭；單一報名項目時可不填項目',
    excelParticipantAliases: ['姓名', '報名人', '參加者姓名'],
    excelContentAliases: ['內容', '備註'],
    defaultItems: [],
  },
};

export const EVENT_TYPE_OPTIONS = Object.values(EVENT_TYPES).map(({ value, label }) => ({ value, label }));

export function normalizeEventType(value) {
  return EVENT_TYPES[value] ? value : 'puja';
}

export function getEventTypeConfig(value) {
  return EVENT_TYPES[normalizeEventType(value)];
}

export function getDefaultItemsForEventType(value) {
  return getEventTypeConfig(value).defaultItems.map((item, index) => ({
    _uid: `preset-${value}-${index}`,
    ...item,
  }));
}
