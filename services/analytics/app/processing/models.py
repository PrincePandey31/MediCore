from datetime import datetime, timezone
from decimal import Decimal
import re
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, StringConstraints, model_validator
from pydantic_core import PydanticCustomError


DemoId = Annotated[str, StringConstraints(pattern=r'^DEMO-[A-Za-z0-9-]{1,64}$')]
TEST_UNITS = {'DEMO-A': 'arb.u.', 'DEMO-B': 'count'}
APPOINTMENT_STATUSES = ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW')


def timestamp(value: object) -> datetime:
    if not isinstance(value, str) or not re.fullmatch(
        r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})', value
    ):
        raise PydanticCustomError('timestamp_format', 'Expected ISO timestamp with explicit offset')
    if not value.endswith('Z') and (int(value[-5:-3]) > 23 or int(value[-2:]) > 59):
        raise PydanticCustomError('timezone_offset', 'Invalid timezone offset')
    try:
        return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(timezone.utc)
    except (ValueError, OverflowError) as exc:
        raise PydanticCustomError('timestamp_invalid', 'Invalid timestamp') from exc


def decimal_value(value: object) -> Decimal:
    if not isinstance(value, str) or not re.fullmatch(r'-?(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?', value):
        raise PydanticCustomError('decimal_format', 'Expected decimal string with up to 12 whole and 6 fractional digits')
    return Decimal(value)


Timestamp = Annotated[datetime, BeforeValidator(timestamp)]
ExactDecimal = Annotated[Decimal, BeforeValidator(decimal_value)]


class Row(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)


class AppointmentRow(Row):
    appointment_id: DemoId
    provider_id: DemoId
    starts_at: Timestamp
    ends_at: Timestamp
    status: Literal['BOOKED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW']
    checked_in_at: Timestamp | None = None
    opened_at: Timestamp | None = None

    @model_validator(mode='after')
    def timeline(self):
        if self.ends_at <= self.starts_at:
            raise PydanticCustomError('scheduled_interval', 'Invalid scheduled interval')
        if self.opened_at is not None and (self.checked_in_at is None or self.opened_at < self.checked_in_at):
            raise PydanticCustomError('attendance_sequence', 'Invalid check-in and encounter sequence')
        if self.status in ('BOOKED', 'CANCELLED', 'NO_SHOW') and (self.checked_in_at is not None or self.opened_at is not None):
            raise PydanticCustomError('attendance_status', 'Unexpected attendance timestamps')
        if self.status == 'CHECKED_IN' and self.opened_at is not None:
            raise PydanticCustomError('attendance_status', 'Encounter has not started')
        return self


class LabRow(Row):
    order_id: DemoId
    test_code: Literal['DEMO-A', 'DEMO-B']
    value: ExactDecimal
    unit: Literal['arb.u.', 'count']
    reference_low: ExactDecimal | None = None
    reference_high: ExactDecimal | None = None
    ordered_at: Timestamp
    recorded_at: Timestamp

    @model_validator(mode='after')
    def metadata(self):
        if self.unit != TEST_UNITS[self.test_code]:
            raise PydanticCustomError('unit_mismatch', 'Unit does not match test code')
        if (self.reference_low is None) != (self.reference_high is None):
            raise PydanticCustomError('reference_pair', 'Reference bounds must be supplied together')
        if self.reference_low is not None and self.reference_high is not None and self.reference_low > self.reference_high:
            raise PydanticCustomError('reference_order', 'Reference bounds are reversed')
        if self.recorded_at < self.ordered_at:
            raise PydanticCustomError('result_sequence', 'Result predates order')
        return self
