package controller

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestCanvasRechargePurchaseURL(t *testing.T) {
	t.Run("returns empty when the runtime setting is empty", func(t *testing.T) {
		t.Setenv(canvasRechargePurchaseURLEnvironment, "")

		assert.Empty(t, canvasRechargePurchaseURL())
	})

	t.Run("trims the configured runtime URL", func(t *testing.T) {
		t.Setenv(canvasRechargePurchaseURLEnvironment, "  https://go.pixmiao.com/recharge  ")

		assert.Equal(t, "https://go.pixmiao.com/recharge", canvasRechargePurchaseURL())
	})
}

func setCanvasRechargeFeeNoticeEnvironment(t *testing.T, minYuan, percent, label, contact string) {
	t.Helper()
	t.Setenv(canvasRechargeFeeFreeMinYuanEnvironment, minYuan)
	t.Setenv(canvasRechargeServiceFeePercentEnvironment, percent)
	t.Setenv(canvasRechargeContactLabelEnvironment, label)
	t.Setenv(canvasRechargeContactEnvironment, contact)
}

func TestCanvasRechargeFeeNoticeFromEnvironment(t *testing.T) {
	t.Run("a contact number is shown to copy", func(t *testing.T) {
		setCanvasRechargeFeeNoticeEnvironment(t, " 300 ", " 3 ", " 客服 QQ ", " 3653625238 ")

		notice := canvasRechargeFeeNoticeFromEnvironment()

		require.NotNil(t, notice)
		assert.Equal(t, canvasRechargeFeeNotice{
			FeeFreeMinYuan:    300,
			ServiceFeePercent: 3,
			ContactLabel:      "客服 QQ",
			Contact:           "3653625238",
			ContactKind:       "text",
		}, *notice)
	})

	t.Run("an https contact is a link", func(t *testing.T) {
		setCanvasRechargeFeeNoticeEnvironment(t, "300", "2.5", "私信", "https://qm.qq.com/q/abc")

		notice := canvasRechargeFeeNoticeFromEnvironment()

		require.NotNil(t, notice)
		assert.Equal(t, "link", notice.ContactKind)
		assert.Equal(t, 2.5, notice.ServiceFeePercent)
	})

	t.Run("anything but a plain https address is text", func(t *testing.T) {
		for _, contact := range []string{"https://", "http://example.com/chat", "https://user:pw@example.com/chat", "weixin:pixmiao", "qq.com/pixmiao", `https://example.com/a\b`, "https://example.com/a\tb", "https://example.com:99999/chat", "https://:443/chat"} {
			setCanvasRechargeFeeNoticeEnvironment(t, "300", "3", "客服微信", contact)

			notice := canvasRechargeFeeNoticeFromEnvironment()

			require.NotNil(t, notice, contact)
			assert.Equal(t, "text", notice.ContactKind, contact)
		}
	})

	t.Run("no notice unless all four settings are valid", func(t *testing.T) {
		cases := map[string][4]string{
			"all empty":            {"", "", "", ""},
			"minimum missing":      {"", "3", "客服 QQ", "3653625238"},
			"minimum zero":         {"0", "3", "客服 QQ", "3653625238"},
			"minimum not integer":  {"300.5", "3", "客服 QQ", "3653625238"},
			"percent missing":      {"300", "", "客服 QQ", "3653625238"},
			"percent zero":         {"300", "0", "客服 QQ", "3653625238"},
			"percent 100 or more":  {"300", "100", "客服 QQ", "3653625238"},
			"percent not a number": {"300", "3%", "客服 QQ", "3653625238"},
			"percent NaN":          {"300", "NaN", "客服 QQ", "3653625238"},
			"label blank":          {"300", "3", "  ", "3653625238"},
			"contact blank":        {"300", "3", "客服 QQ", "  "},
		}
		for name, values := range cases {
			setCanvasRechargeFeeNoticeEnvironment(t, values[0], values[1], values[2], values[3])

			assert.Nil(t, canvasRechargeFeeNoticeFromEnvironment(), name)
		}
	})
}
