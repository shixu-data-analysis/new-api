package controller

import (
	"net/url"
	"os"
	"strconv"
	"strings"
)

// The recharge codes Canvas sells come from a shop outside New API. Its address and the notice shown before buying are
// runtime settings that each deploy writes from the Canvas release contract.
const (
	canvasRechargePurchaseURLEnvironment       = "CANVAS_RECHARGE_PURCHASE_URL"
	canvasRechargeFeeFreeMinYuanEnvironment    = "CANVAS_RECHARGE_FEE_FREE_MIN_YUAN"
	canvasRechargeServiceFeePercentEnvironment = "CANVAS_RECHARGE_SERVICE_FEE_PERCENT"
	canvasRechargeContactLabelEnvironment      = "CANVAS_RECHARGE_CONTACT_LABEL"
	canvasRechargeContactEnvironment           = "CANVAS_RECHARGE_CONTACT"
	canvasRechargeContactKindLink              = "link"
	canvasRechargeContactKindText              = "text"
)

func canvasRechargePurchaseURL() string {
	return strings.TrimSpace(os.Getenv(canvasRechargePurchaseURLEnvironment))
}

// canvasRechargeFeeNotice tells the customer, before the shop opens, that buying there costs a service fee and that an
// order of at least the minimum placed through the contact is free of it.
type canvasRechargeFeeNotice struct {
	FeeFreeMinYuan    int     `json:"fee_free_min_yuan"`
	ServiceFeePercent float64 `json:"service_fee_percent"`
	ContactLabel      string  `json:"contact_label"`
	Contact           string  `json:"contact"`
	// ContactKind is link when the contact is an https address the clients open, text when they show it to copy.
	// Only https: Desktop opens nothing else in the system browser.
	ContactKind string `json:"contact_kind"`
}

// canvasRechargeFeeNoticeFromEnvironment returns nil unless all four settings are present and valid: the clients then
// open the shop without a notice. The release contract checks the same rules before a deploy writes them, and refuses
// an https contact that is not a valid link.
func canvasRechargeFeeNoticeFromEnvironment() *canvasRechargeFeeNotice {
	minYuan, err := strconv.Atoi(strings.TrimSpace(os.Getenv(canvasRechargeFeeFreeMinYuanEnvironment)))
	if err != nil || minYuan <= 0 {
		return nil
	}
	percent, err := strconv.ParseFloat(strings.TrimSpace(os.Getenv(canvasRechargeServiceFeePercentEnvironment)), 64)
	// Written as the range it must fall in, so NaN, which every comparison rejects, gives no notice too.
	if err != nil || !(percent > 0 && percent < 100) {
		return nil
	}
	label := strings.TrimSpace(os.Getenv(canvasRechargeContactLabelEnvironment))
	contact := strings.TrimSpace(os.Getenv(canvasRechargeContactEnvironment))
	if label == "" || contact == "" {
		return nil
	}
	return &canvasRechargeFeeNotice{
		FeeFreeMinYuan:    minYuan,
		ServiceFeePercent: percent,
		ContactLabel:      label,
		Contact:           contact,
		ContactKind:       canvasRechargeContactKind(contact),
	}
}

// canvasRechargeContactKind decides once whether the clients open the contact. A link must also pass the clients' own
// check, else they would drop the whole notice: url.Parse already refuses control characters, but it accepts a
// backslash and any port number, which the clients refuse.
func canvasRechargeContactKind(contact string) string {
	if strings.ContainsRune(contact, '\\') {
		return canvasRechargeContactKindText
	}
	parsed, err := url.Parse(contact)
	if err != nil || parsed.Scheme != "https" || parsed.Hostname() == "" || parsed.User != nil {
		return canvasRechargeContactKindText
	}
	if port := parsed.Port(); port != "" {
		if number, err := strconv.Atoi(port); err != nil || number > 65535 {
			return canvasRechargeContactKindText
		}
	}
	return canvasRechargeContactKindLink
}
